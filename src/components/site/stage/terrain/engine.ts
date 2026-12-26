import { projection, type Camera, type Projection, type Viewport } from "./camera";
import { fragment, LAYERS, vertex } from "./shader";

/** West, south, east, north in kilometers. */
export type Box = readonly [number, number, number, number];

export type Page = "home" | "medevac";

/** Lit ground color. Finer layers fade in over coarser ones as the camera gets close. */
export type Layer = {
  image: string;
  box: Box;
  /** Kilometers per screen pixel where this layer starts and finishes fading out. */
  fade?: readonly [number, number];
  /** Which pages use it, and in what order it loads there. Group 1 has to arrive before the map appears. */
  needs: Partial<Record<Page, 1 | 2>>;
};

export type Look = {
  /** Darkens the top edge behind the header, 0 to 1. */
  head: number;
  /** Darkens the bottom behind the sentence, 0 to 1. */
  foot: number;
  /** Where the bottom shade starts and ends, 0 to 1 down the screen. */
  footRange: readonly [number, number];
  /** The top and bottom of what the map shows through, 0 to 1 down the screen. */
  window: readonly [number, number];
  /** 0 is late afternoon, 1 is blank paper. */
  paper: number;
  /** 0 is late afternoon, 1 is before daylight. */
  night: number;
  /** Turns the shadows blue so the route stands out, and the darkest ground to the page's own dark, 0 to 1. */
  cool: number;
  /** 0 is dark past the edges of the map, 1 shows what is behind it there. */
  clear: number;
  exposure: number;
};

const ramp = (x: number, a: number, b: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Haze between a camera at `height` and the ground, per km of view. It gets thinner with altitude, over `depth` km. */
const density = (height: number, depth: number) => (Math.exp(-GROUND / depth) - Math.exp(-height / depth)) * (depth / height);
/** Typical height of the ground, in km. */
const GROUND = 1.3;

function compile(gl: WebGL2RenderingContext) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const logs = (gl.getAttachedShaders(program) ?? []).map((s) => gl.getShaderInfoLog(s)).join("\n");
    throw new Error(`Map shader failed: ${gl.getProgramInfoLog(program)} ${logs}`);
  }
  const uniforms = new Map<string, WebGLUniformLocation | null>();
  return {
    program,
    at(name: string) {
      if (!uniforms.has(name)) uniforms.set(name, gl.getUniformLocation(program, name));
      return uniforms.get(name)!;
    },
  };
}

/** Draws the map. It gives back null where the browser can't. */
export function createTerrain(canvas: HTMLCanvasElement, layers: readonly Layer[]) {
  const context = canvas.getContext("webgl2", {
    antialias: false,
    depth: false,
    failIfMajorPerformanceCaveat: true,
    powerPreference: "high-performance",
  });
  if (!context) return null;
  const gl = context;
  const abort = new AbortController();
  const { program, at } = compile(gl);
  gl.useProgram(program);
  gl.bindVertexArray(gl.createVertexArray());
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);

  function texture(source: ImageBitmap | null) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (source) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }

  const empty = texture(null);
  const ready: { map: WebGLTexture; since: number }[] = [];
  const loading: Promise<void>[] = [];
  let lost = false;
  canvas.addEventListener("webglcontextlost", () => (lost = true));

  async function fetchLayer(index: number) {
    const { image } = layers[index];
    const response = await fetch(image, { signal: abort.signal });
    if (!response.ok) throw new Error(`${image} returned ${response.status}`);
    const bitmap = await createImageBitmap(await response.blob(), {
      colorSpaceConversion: "none",
      premultiplyAlpha: "none",
    });
    if (lost || abort.signal.aborted) return;
    ready[index] = { map: texture(bitmap), since: performance.now() };
    bitmap.close();
  }

  return {
    /** Fetches one group of a page's layers. Anything already here is skipped. */
    load: (page: Page, group: number) =>
      Promise.all(layers.map((layer, i) => layer.needs[page] === group && (loading[i] ??= fetchLayer(i)))),
    /** True once a page has what it needs to show its first view. */
    has: (page: Page) => !lost && layers.every((layer, i) => layer.needs[page] !== 1 || ready[i]),
    /** True while a new layer is still fading in. */
    get busy() {
      return ready.some((layer) => layer && performance.now() - layer.since < 450);
    },
    get lost() {
      return lost;
    },
    resize(view: Viewport, pixels: number) {
      const width = Math.round(view.width * pixels);
      const height = Math.round(view.height * pixels);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
    },
    /** Returns the view so labels can share it. */
    render(camera: Camera, view: Viewport, look: Look): Projection {
      const p = projection(camera, view);
      if (lost || !ready[0]) return p;
      const now = performance.now();
      const pixels = canvas.width / view.width;
      const height = camera.distance + 1;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(at("uSize"), canvas.width, canvas.height);
      gl.uniform4f(at("uView"), ...p.target, p.center[0] * pixels, canvas.height - p.center[1] * pixels);
      gl.uniform4f(at("uCamera"), p.sin, p.cos, 1 / (p.scale * pixels), height - GROUND);
      const [thin, low] = [density(height, 7.5), density(height, 0.74) * 0.038];
      gl.uniform3f(at("uAir"), 0.0072 * thin + low, 0.0084 * thin + low, 0.0104 * thin + low);
      gl.uniform4f(at("uShade"), look.head, look.foot, look.footRange[0], look.footRange[1]);
      gl.uniform2f(at("uWindow"), ...look.window);
      gl.uniform1f(at("uExposure"), look.exposure);
      gl.uniform1f(at("uNight"), look.night);
      gl.uniform1f(at("uCool"), look.cool);
      gl.uniform1f(at("uPaper"), look.paper);
      gl.uniform1f(at("uClear"), look.clear);
      for (let i = 0; i < LAYERS; i++) {
        const { box, fade } = layers[i] ?? layers[0];
        const layer = ready[i];
        const shown = layer ? Math.min(1, (now - layer.since) / 400) : 0;
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, layer?.map ?? empty);
        gl.uniform1i(at(`uMap${i}`), i);
        gl.uniform4fv(at(`uBox[${i}]`), box);
        gl.uniform2f(
          at(`uBlend[${i}]`),
          shown * (fade ? 1 - ramp(1 / p.scale, fade[0], fade[1]) : 1),
          Math.min(box[2] - box[0], box[3] - box[1]) * 0.07,
        );
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return p;
    },
    dispose() {
      abort.abort();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
