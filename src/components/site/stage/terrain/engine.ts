import { EARTH, projection, type Camera, type Projection, type Viewport } from "./camera";
import { LAYERS, landFragment, landVertex, skyFragment, skyVertex } from "./shaders";

/** West, south, east, north in kilometers. */
export type Box = readonly [number, number, number, number];

export type Page = "home" | "medevac";
/** Which pages use an asset, and in what order it loads there. Group 1 has to arrive before the view appears. */
export type Needs = Partial<Record<Page, 1 | 2 | 3>>;

/** Lit ground color. Finer layers fade in over coarser ones as the camera gets close. */
export type Layer = {
  image: string;
  box: Box;
  /** Kilometers per screen pixel where this layer starts and finishes fading out. */
  fade?: readonly [number, number];
  needs: Needs;
};
/** Elevation. Each level cuts a hole in the one before it. */
export type Level = {
  image: string;
  box: Box;
  /** Kilometers between samples. */
  step: number;
  /** Kilometers per unit of stored elevation. */
  unit: number;
  needs: Needs;
};
export type Assets = { layers: readonly Layer[]; levels: readonly Level[] };

export type Look = {
  /** Darkens the top edge behind the header, 0 to 1. */
  head: number;
  /** Darkens the bottom behind the sentence, 0 to 1. */
  foot: number;
  /** Where the bottom shade starts and ends, 0 to 1 down the screen. */
  footRange: readonly [number, number];
  /** 0 is late afternoon, 1 is blank paper. */
  paper: number;
  /** 0 is late afternoon, 1 is after sunset. */
  dusk: number;
  /** Turns the map's shadows blue so the route stands out, 0 to 1. */
  cool: number;
  exposure: number;
};

const QUADS = 64;
const SUN = (280 * Math.PI) / 180;
const NOWHERE: Box = [1e6, 1e6, -1e6, -1e6];
const SUMMIT = 7.7;

type Relief = Level & { texture: WebGLTexture; width: number; height: number };

const ramp = (x: number, a: number, b: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Tuck each level a little under the next one so no sky shows through the seam. */
const overlap = ({ box: [west, south, east, north], step }: Level): Box => [
  west + step * 2,
  south + step * 2,
  east - step * 2,
  north - step * 2,
];
/** Relief eases to a flat chart as the camera climbs, which keeps the wide map cheap to draw. */
const flatness = (scale: number, pitch: number) => Math.max(ramp(scale, 0.05, 0.1), ramp(pitch, 62, 84));

function compile(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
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
    throw new Error(`Terrain shader failed: ${gl.getProgramInfoLog(program)} ${logs}`);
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

/** One reusable grid. Its outer ring hangs down to hide gaps between detail levels. */
function buildGrid(gl: WebGL2RenderingContext) {
  const side = QUADS + 1;
  const points: number[] = [];
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) points.push(i, j, 0);
  const index: number[] = [];
  const quad = (a: number, b: number, c: number, d: number) => index.push(a, b, c, b, d, c);
  for (let j = 0; j < QUADS; j++)
    for (let i = 0; i < QUADS; i++) {
      const a = j * side + i;
      quad(a, a + 1, a + side, a + side + 1);
    }
  const edges = [
    (k: number) => [k, 0],
    (k: number) => [k, QUADS],
    (k: number) => [0, k],
    (k: number) => [QUADS, k],
  ];
  for (const edge of edges) {
    const start = points.length / 3;
    for (let k = 0; k < side; k++) points.push(...edge(k), 1);
    for (let k = 0; k < QUADS; k++) {
      const [i, j] = edge(k);
      const [m, n] = edge(k + 1);
      quad(j * side + i, n * side + m, start + k, start + k + 1);
    }
  }
  const array = gl.createVertexArray();
  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW);
  return { array, count: index.length };
}

/** Tiling slope noise. It only breaks up the nearest hillsides, where the data runs out. */
function buildNoise(size: number) {
  const height = new Float32Array(size * size);
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let cells = 8, gain = 1; cells <= size / 2; cells *= 2, gain *= 0.56) {
    const grid = Float32Array.from({ length: cells * cells }, random);
    const span = size / cells;
    for (let y = 0; y < size; y++) {
      const v = y / span;
      const j = Math.floor(v);
      const t = v - j;
      const fy = t * t * (3 - 2 * t);
      const row = (j % cells) * cells;
      const next = ((j + 1) % cells) * cells;
      for (let x = 0; x < size; x++) {
        const u = x / span;
        const i = Math.floor(u);
        const s = u - i;
        const fx = s * s * (3 - 2 * s);
        const e = (i + 1) % cells;
        const value =
          (grid[row + i] * (1 - fx) + grid[row + e] * fx) * (1 - fy) +
          (grid[next + i] * (1 - fx) + grid[next + e] * fx) * fy;
        height[y * size + x] += gain * (1 - Math.abs(2 * value - 1));
      }
    }
  }
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const at = (i: number, j: number) => height[((j + size) % size) * size + ((i + size) % size)];
      const k = (y * size + x) * 4;
      pixels[k] = Math.max(0, Math.min(255, 128 + (at(x + 1, y) - at(x - 1, y)) * 300));
      pixels[k + 1] = Math.max(0, Math.min(255, 128 + (at(x, y + 1) - at(x, y - 1)) * 300));
      pixels[k + 3] = 255;
    }
  return pixels;
}

async function bitmap(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return createImageBitmap(await response.blob(), {
    colorSpaceConversion: "none",
    premultiplyAlpha: "none",
  });
}

export function createTerrain(canvas: HTMLCanvasElement, assets: Assets) {
  const context = canvas.getContext("webgl2", {
    alpha: false,
    antialias: true,
    failIfMajorPerformanceCaveat: true,
    powerPreference: "high-performance",
  });
  if (!context) return null;
  const gl = context;
  const abort = new AbortController();
  const sky = compile(gl, skyVertex, skyFragment);
  const land = compile(gl, landVertex, landFragment);
  const grid = buildGrid(gl);
  const blank = gl.createVertexArray();
  const anisotropic = gl.getExtension("EXT_texture_filter_anisotropic");
  const anisotropy = anisotropic
    ? Math.min(8, gl.getParameter(anisotropic.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number)
    : 1;
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);

  function texture(source: ImageBitmap | { size: number; pixels: Uint8Array } | null, exact = false) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (!source) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    } else if ("pixels" in source) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, source.size, source.size, 0, gl.RGBA, gl.UNSIGNED_BYTE, source.pixels);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    }
    const wrap = source && "pixels" in source ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, exact ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, exact ? gl.NEAREST : gl.LINEAR_MIPMAP_LINEAR);
    if (!exact) {
      gl.generateMipmap(gl.TEXTURE_2D);
      if (anisotropic) gl.texParameterf(gl.TEXTURE_2D, anisotropic.TEXTURE_MAX_ANISOTROPY_EXT, anisotropy);
    }
    return t;
  }

  const empty = texture(null);
  const noise = texture({ size: 512, pixels: buildNoise(512) });
  const colors: { map: WebGLTexture; since: number }[] = [];
  const reliefs: Relief[] = [];
  let lost = false;
  canvas.addEventListener("webglcontextlost", () => (lost = true));

  async function loadLayer(index: number) {
    const image = await bitmap(assets.layers[index].image, abort.signal);
    if (lost || abort.signal.aborted) return;
    colors[index] = { map: texture(image), since: performance.now() };
    image.close();
  }
  async function loadLevel(index: number) {
    const image = await bitmap(assets.levels[index].image, abort.signal);
    if (lost || abort.signal.aborted) return;
    reliefs[index] = {
      ...assets.levels[index],
      texture: texture(image, true),
      width: image.width,
      height: image.height,
    };
    image.close();
  }
  const loading = new Map<string, Promise<void>>();
  const once = (key: string, start: () => Promise<void>) => {
    if (!loading.has(key)) loading.set(key, start());
    return loading.get(key)!;
  };

  function common(p: typeof land, view: Projection, look: Look) {
    gl.useProgram(p.program);
    gl.uniform3fv(p.at("uEye"), view.eye);
    gl.uniform2f(p.at("uSun"), Math.sin(SUN), Math.cos(SUN));
    gl.uniform1f(p.at("uLevel"), view.curve);
    gl.uniform1f(p.at("uDusk"), look.dusk);
    gl.uniform1f(p.at("uExposure"), look.exposure);
    gl.uniform1f(p.at("uCool"), look.cool);
    gl.uniform2f(p.at("uSize"), canvas.width, canvas.height);
    gl.uniform4f(p.at("uShade"), look.head, look.foot, look.footRange[0], look.footRange[1]);
    gl.uniform1f(p.at("uPaper"), look.paper);
  }

  /** Walks a quadtree and draws each visible tile with just enough triangles. */
  function drawLevel(relief: Relief, hole: Box, detail: number, view: Projection, flat: number, pixels: number) {
    gl.uniform4fv(land.at("uHole"), hole);
    gl.uniform2f(land.at("uStep"), relief.step, relief.unit);
    gl.uniform4f(land.at("uPatch"), relief.box[0], relief.box[3], 0, 0);
    gl.uniform1f(land.at("uDetail"), detail);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, relief.texture);

    const { matrix: m, eye } = view;
    const tiles: { i: number; j: number; span: number; near: number }[] = [];
    const visit = (i: number, j: number, size: number) => {
      if (i >= relief.width - 1 || j >= relief.height - 1) return;
      const x0 = relief.box[0] + i * relief.step;
      const x1 = relief.box[0] + Math.min(i + size, relief.width) * relief.step;
      const y1 = relief.box[3] - j * relief.step;
      const y0 = relief.box[3] - Math.min(j + size, relief.height) * relief.step;
      if (x0 > hole[0] && y0 > hole[1] && x1 < hole[2] && y1 < hole[3]) return;
      const near = Math.hypot(
        Math.max(x0 - eye[0], 0, eye[0] - x1),
        Math.max(y0 - eye[1], 0, eye[1] - y1),
        Math.max(eye[2] - SUMMIT, 0),
      );
      const far = Math.hypot(
        Math.max(Math.abs(x0 - eye[0]), Math.abs(x1 - eye[0])),
        Math.max(Math.abs(y0 - eye[1]), Math.abs(y1 - eye[1])),
      );
      const floor = (-view.curve * far * far) / EARTH;
      const outside = [0, 0, 0, 0, 0];
      for (let c = 0; c < 8; c++) {
        const x = c & 1 ? x1 : x0;
        const y = c & 2 ? y1 : y0;
        const z = c & 4 ? SUMMIT : floor;
        const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
        const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
        const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
        if (cx < -cw) outside[0]++;
        if (cx > cw) outside[1]++;
        if (cy < -cw) outside[2]++;
        if (cy > cw) outside[3]++;
        if (cw < 0) outside[4]++;
      }
      if (outside.includes(8)) return;
      const span = size / QUADS;
      const cell = (span * relief.step * view.focal) / Math.max(near, 0.5);
      if (span > 1 && flat < 1 && cell > pixels) {
        const half = size / 2;
        visit(i, j, half);
        visit(i + half, j, half);
        visit(i, j + half, half);
        visit(i + half, j + half, half);
        return;
      }
      tiles.push({ i, j, span, near });
    };
    let root = QUADS;
    while (root < Math.max(relief.width, relief.height)) root *= 2;
    visit(0, 0, root);
    tiles.sort((a, b) => a.near - b.near);
    for (const t of tiles) {
      gl.uniform4f(land.at("uChunk"), t.i, t.j, t.span, t.span * relief.step * 0.8);
      gl.drawElements(gl.TRIANGLES, grid.count, gl.UNSIGNED_SHORT, 0);
    }
    return tiles.length;
  }

  return {
    tiles: 0,
    /** Fetches one group of a page's assets. Anything already here is skipped. */
    load(page: Page, group: number) {
      return Promise.all([
        ...assets.layers.map((a, i) => (a.needs[page] === group ? once(`c${i}`, () => loadLayer(i)) : null)),
        ...assets.levels.map((a, i) => (a.needs[page] === group ? once(`h${i}`, () => loadLevel(i)) : null)),
      ]);
    },
    /** True once a page has what it needs to show its first view. */
    has(page: Page) {
      return (
        !lost &&
        assets.layers.every((a, i) => a.needs[page] !== 1 || colors[i]) &&
        assets.levels.every((a, i) => a.needs[page] !== 1 || reliefs[i])
      );
    },
    /** True while a new layer is still fading in. */
    get busy() {
      return colors.some((c) => c && performance.now() - c.since < 450);
    },
    get lost() {
      return lost;
    },
    resize(view: Viewport, density: number) {
      const width = Math.round(view.width * density);
      const height = Math.round(view.height * density);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
    },
    /** `pixels` is the largest triangle edge allowed on screen. Returns the view so labels can share it. */
    render(camera: Camera, view: Viewport, look: Look, pixels = 3): Projection {
      const p = projection(camera, view);
      if (lost || !reliefs[0]) return p;
      const now = performance.now();
      const scale = camera.distance / p.focal;
      const flat = flatness(scale, camera.pitch);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.DEPTH_BUFFER_BIT);

      common(land, p, look);
      gl.uniformMatrix4fv(land.at("uMatrix"), false, p.matrix);
      gl.uniform1f(land.at("uFlat"), flat);
      gl.uniform1i(land.at("uHeight"), 0);
      for (let i = 0; i < LAYERS; i++) {
        const { box, fade } = assets.layers[i] ?? assets.layers[0];
        const color = colors[i];
        const shown = color ? Math.min(1, (now - color.since) / 400) : 0;
        gl.activeTexture(gl.TEXTURE1 + i);
        gl.bindTexture(gl.TEXTURE_2D, color?.map ?? empty);
        gl.uniform1i(land.at(`uMap${i}`), 1 + i);
        gl.uniform4fv(land.at(`uBox[${i}]`), box);
        gl.uniform2f(
          land.at(`uBlend[${i}]`),
          shown * (fade ? 1 - ramp(scale, fade[0], fade[1]) : 1),
          Math.min(box[2] - box[0], box[3] - box[1]) * 0.07,
        );
      }
      gl.activeTexture(gl.TEXTURE1 + LAYERS);
      gl.bindTexture(gl.TEXTURE_2D, noise);
      gl.uniform1i(land.at("uNoise"), 1 + LAYERS);
      gl.bindVertexArray(grid.array);

      const levels = flat < 1 ? reliefs.filter(Boolean) : reliefs.slice(0, 1);
      this.tiles = 0;
      for (let i = levels.length - 1; i >= 0; i--)
        this.tiles += drawLevel(levels[i], levels[i + 1] ? overlap(levels[i + 1]) : NOWHERE, i ? 1 : 0, p, flat, pixels);

      common(sky, p, look);
      const density = canvas.width / view.width;
      gl.uniform3fv(sky.at("uRight"), p.right);
      gl.uniform3fv(sky.at("uUp"), p.up);
      gl.uniform3fv(sky.at("uForward"), p.forward);
      gl.uniform3f(sky.at("uLens"), p.center[0] * density, p.center[1] * density, p.focal * density);
      gl.bindVertexArray(blank);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return p;
    },
    dispose() {
      abort.abort();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

export type Terrain = NonNullable<ReturnType<typeof createTerrain>>;
