import type { Color, Web } from "./web";

/** The same as in main.css. */
export const NIGHT: Color = [7 / 255, 9 / 255, 13 / 255];
export const BONE: Color = [244 / 255, 244 / 255, 241 / 255];
export const SIGNAL: Color = [244 / 255, 112 / 255, 47 / 255];

/** Numbers per dot, in the order the shader reads them: where, how big, how solid, its color, and how hollow it is. */
export const EACH = 8;
/** Dots sit in a small picture of numbers, this many to a row, so a link can look up both of its ends. */
const ROW = 64;
/** About how many things were saved. Each one is a speck on its way to a note. */
const SPECKS = 12000;
/** What draws on a computer without a graphics chip. */
const SOFTWARE = /swiftshader|llvmpipe|software|basic render/i;

const HEAD = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D uDots;
uniform vec2 uScreen;
uniform float uDpr;
vec4 dot_(uint i) { return texelFetch(uDots, ivec2(int(i) % ${ROW}, int(i) / ${ROW}), 0); }
vec4 place(vec2 p) { return vec4(p.x / uScreen.x * 2.0 - 1.0, 1.0 - p.y / uScreen.y * 2.0, 0.0, 1.0); }
`;
const FRAGMENT = `#version 300 es
precision highp float;
`;

const linkShaders = [
  `${HEAD}
layout(location = 0) in uvec2 aEnds;
layout(location = 1) in vec4 aColor;
uniform float uWidth;
uniform float uAlpha;
uniform float uLit;
uniform float uWhite;
uniform float uQuiet;
out vec4 vColor;
out float vAcross;
void main() {
  // For each end: where it is, how much of it is there, and how much someone is pointing at it.
  vec4 a = dot_(aEnds.x), b = dot_(aEnds.y);
  float there = min(a.z, b.z);
  float lit = max(a.w, b.w);
  float alpha = there * (uAlpha * aColor.a * uQuiet * (1.0 - lit) + uLit * lit);
  if (alpha < 0.002) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vec2 way = b.xy - a.xy;
  vec2 across = normalize(vec2(-way.y, way.x) + 1e-5);
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  float wide = mix(uWidth, uWidth * 1.35, lit) * 0.5;
  float reach = wide + 0.5 / uDpr;
  vAcross = (corner.y * 2.0 - 1.0) * reach * uDpr;
  vColor = vec4(mix(aColor.rgb, mix(aColor.rgb, vec3(0.957, 0.957, 0.945), uWhite), lit), alpha);
  gl_Position = place(mix(a.xy, b.xy, corner.x) + across * (corner.y * 2.0 - 1.0) * reach);
}`,
  `${FRAGMENT}
uniform float uWidth;
uniform float uDpr;
in vec4 vColor;
in float vAcross;
out vec4 color;
void main() {
  float cover = clamp(uWidth * 0.5 * uDpr + 0.5 - abs(vAcross), 0.0, 1.0);
  color = vec4(vColor.rgb * vColor.a * cover, 0.0);
}`,
];

const dotShaders = [
  `${HEAD}
layout(location = 0) in vec4 aAt;
layout(location = 1) in vec4 aColor;
uniform float uEdge;
out vec2 vAt;
flat out vec4 vColor;
flat out vec2 vShape;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  float reach = aAt.z + uEdge + 1.0 / uDpr;
  if (aAt.w < 0.004 || aAt.z < 0.05) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vAt = corner * reach;
  vColor = vec4(aColor.rgb, aAt.w);
  vShape = vec2(aAt.z, aColor.a);
  gl_Position = place(aAt.xy + corner * reach);
}`,
  `${FRAGMENT}
uniform float uDpr;
uniform float uEdge;
uniform vec3 uNight;
in vec2 vAt;
flat in vec4 vColor;
flat in vec2 vShape;
out vec4 color;
void main() {
  // How far outside the edge of the dot this is. A thin dark line around it keeps it apart from the links.
  float out_ = length(vAt) - vShape.x;
  float whole = clamp(0.5 - (out_ - uEdge) * uDpr, 0.0, 1.0);
  float fill = clamp(0.5 - out_ * uDpr, 0.0, 1.0);
  float hole = clamp(0.5 - (out_ + 1.5) * uDpr, 0.0, 1.0) * vShape.y;
  color = vec4(mix(uNight, vColor.rgb, fill * (1.0 - hole)), 1.0) * whole * vColor.a;
}`,
];

const speckShaders = [
  `${HEAD}
layout(location = 0) in uint aDot;
layout(location = 1) in vec4 aLuck;
layout(location = 2) in vec4 aColor;
uniform float uGather;
uniform float uSize;
out vec4 vColor;
void main() {
  vec2 to = dot_(aDot).xy;
  // They set off one after another, from all over and from past the edges, and curve in.
  float through = clamp((uGather - aLuck.z * 0.5) / 0.46, 0.0, 1.0);
  float t = through * through * (3.0 - 2.0 * through);
  vec2 from = uScreen * (0.5 + (aLuck.xy - 0.5) * 1.7);
  vec2 way = to - from;
  vec2 at = from + way * t + vec2(-way.y, way.x) * (aLuck.w - 0.5) * 0.55 * sin(3.14159 * t);
  float shown = smoothstep(0.0, 0.14, uGather) * (1.0 - smoothstep(0.93, 1.0, through));
  vColor = vec4(mix(vec3(0.62, 0.65, 0.70), aColor.rgb, smoothstep(0.25, 0.8, t)), shown * mix(0.62, 1.0, t));
  gl_Position = shown > 0.0 ? place(at) : vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = uSize * mix(0.8, 1.5, aLuck.w) * uDpr;
}`,
  `${FRAGMENT}
in vec4 vColor;
out vec4 color;
void main() {
  float cover = smoothstep(0.5, 0.3, length(gl_PointCoord - 0.5));
  color = vec4(vColor.rgb * vColor.a * cover, 0.0);
}`,
];

const glowShaders = [
  `${HEAD}
layout(location = 0) in vec4 aAt;
layout(location = 1) in vec4 aColor;
out vec2 vAt;
flat out vec4 vColor;
void main() {
  vAt = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vColor = vec4(aColor.rgb, aAt.w);
  gl_Position = aAt.w > 0.0 ? place(aAt.xy + vAt * aAt.z) : vec4(2.0, 2.0, 2.0, 1.0);
}`,
  `${FRAGMENT}
in vec2 vAt;
flat in vec4 vColor;
out vec4 color;
void main() {
  float near = max(0.0, 1.0 - length(vAt));
  color = vec4(vColor.rgb * vColor.a * (0.55 * near * near + 0.45 * pow(near, 5.0)), 0.0);
}`,
];

export type Look = {
  /** The screen, in CSS pixels. */
  w: number;
  h: number;
  dpr: number;
  /** How wide the links are, how strong, and how strong the lit ones are. It's 0 while none of them are. */
  width: number;
  links: number;
  lit: number;
  /** How much of the lit ones' own color turns white. */
  white: number;
  /** What's left of the other links while someone points at something, or the web goes dark. 0 to 1. */
  quiet: number;
  /** How far the specks have come. They're all in at 1. */
  gather: number;
};
export type Painter = NonNullable<ReturnType<typeof createPainter>>;

/** Draws the web. Everything it needs to know about each dot is in `dots`, already on the screen. */
export function createPainter(canvas: HTMLCanvasElement, web: Web, extra: number) {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    powerPreference: "high-performance",
    // Without a graphics chip it would only crawl, so those computers get the picture of it.
    failIfMajorPerformanceCaveat: true,
  });
  // Some browsers don't count that as slow, but the name of what draws gives it away.
  const names = gl?.getExtension("WEBGL_debug_renderer_info");
  if (!gl || (names && SOFTWARE.test(gl.getParameter(names.UNMASKED_RENDERER_WEBGL)))) return null;

  const program = ([vertex, fragment]: string[]) => {
    const made = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(made, shader);
    }
    gl.linkProgram(made);
    if (!gl.getProgramParameter(made, gl.LINK_STATUS) && !gl.isContextLost()) {
      const logs = gl.getAttachedShaders(made)!.map((shader) => gl.getShaderInfoLog(shader));
      throw new Error([gl.getProgramInfoLog(made), ...logs].join("\n"));
    }
    const places = new Map<string, WebGLUniformLocation | null>();
    const at = (name: string) => {
      if (!places.has(name)) places.set(name, gl.getUniformLocation(made, name));
      return places.get(name)!;
    };
    return { made, at };
  };
  const [link, dot, speck, glow] = [linkShaders, dotShaders, speckShaders, glowShaders].map(program);

  const total = web.count + extra;
  const rows = Math.ceil(total / ROW);
  /** For the links: where each end is, how much of it is there, and how lit it is. */
  const ends = new Float32Array(ROW * rows * 4);
  const picture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, picture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, ROW, rows);
  for (const [key, value] of [
    [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
    [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ])
    gl.texParameteri(gl.TEXTURE_2D, key, value);

  /** A set of buffers. Each list holds [size, type, whole numbers, stretched to 0 to 1, offset] for one of the inputs. */
  const buffers = (data: ArrayBufferView | number, stride: number, each: number, inputs: [number, number, boolean, boolean, number][]) => {
    const [set, buffer] = [gl.createVertexArray(), gl.createBuffer()];
    gl.bindVertexArray(set);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    if (typeof data === "number") gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    else gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    inputs.forEach(([size, type, whole, stretched, offset], i) => {
      gl.enableVertexAttribArray(i);
      if (whole) gl.vertexAttribIPointer(i, size, type, stride, offset);
      else gl.vertexAttribPointer(i, size, type, stretched, stride, offset);
      gl.vertexAttribDivisor(i, each);
    });
    return { set, buffer };
  };

  // Long links make the haze, and short ones show who belongs together, so the long ones are fainter.
  const strands = new DataView(new ArrayBuffer(web.links.length * 8));
  web.links.forEach(([a, b], i) => {
    const far = Math.hypot(web.x[a] - web.x[b], web.y[a] - web.y[b]);
    strands.setUint16(i * 8, a, true);
    strands.setUint16(i * 8 + 2, b, true);
    const gray = [0.55, 0.6, 0.68];
    gray.forEach((g, k) => strands.setUint8(i * 8 + 4 + k, 255 * (g * 0.62 + ((web.color[a][k] + web.color[b][k]) / 2) * 0.38)));
    strands.setUint8(i * 8 + 7, 255 * Math.min(1, Math.max(0.3, 150 / (far + 60))));
  });
  const linkSet = buffers(strands, 8, 1, [
    [2, gl.UNSIGNED_SHORT, true, false, 0],
    [4, gl.UNSIGNED_BYTE, false, true, 4],
  ]);
  const dotSet = buffers(total * EACH * 4, EACH * 4, 1, [
    [4, gl.FLOAT, false, false, 0],
    [4, gl.FLOAT, false, false, 16],
  ]);
  /** The lit ones once more, so they're in front of the rest. */
  const frontSet = buffers(total * EACH * 4, EACH * 4, 1, [
    [4, gl.FLOAT, false, false, 0],
    [4, gl.FLOAT, false, false, 16],
  ]);
  const front = new Float32Array(total * EACH);
  const MOST = 8;
  const glowSet = buffers(MOST * EACH * 4, EACH * 4, 1, [
    [4, gl.FLOAT, false, false, 0],
    [4, gl.FLOAT, false, false, 16],
  ]);

  // The bigger a dot is, the more of the specks go to it.
  const specks = new DataView(new ArrayBuffer(SPECKS * 12));
  const share = web.radius.map((r) => r * r);
  const whole = share.reduce((sum, s) => sum + s, 0);
  let [to, filled] = [0, share[0]];
  for (let i = 0; i < SPECKS; i++) {
    while (to < web.count - 1 && (filled / whole) * SPECKS <= i) filled += share[++to];
    specks.setUint16(i * 12, to, true);
    for (let k = 0; k < 4; k++) specks.setUint8(i * 12 + 4 + k, Math.random() * 256);
    web.color[to].forEach((c, k) => specks.setUint8(i * 12 + 8 + k, 255 * c));
  }
  const speckSet = buffers(specks, 12, 0, [
    [1, gl.UNSIGNED_SHORT, true, false, 0],
    [4, gl.UNSIGNED_BYTE, false, true, 4],
    [4, gl.UNSIGNED_BYTE, false, true, 8],
  ]);
  gl.bindVertexArray(null);

  return {
    lost: () => gl.isContextLost(),
    /** For each dot, `ends` has how much of it is there, and how lit it is. */
    ends,
    draw(dots: Float32Array, inFront: Iterable<number>, glows: number[][], { w, h, dpr, width, links, lit, white, quiet, gather }: Look) {
      const [across, down] = [Math.round(w * dpr), Math.round(h * dpr)];
      if (canvas.width !== across || canvas.height !== down) [canvas.width, canvas.height] = [across, down];
      gl.viewport(0, 0, across, down);
      gl.clearColor(...NIGHT, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      for (let i = 0; i < total; i++) {
        ends[i * 4] = dots[i * EACH];
        ends[i * 4 + 1] = dots[i * EACH + 1];
      }
      gl.bindTexture(gl.TEXTURE_2D, picture);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ROW, rows, gl.RGBA, gl.FLOAT, ends);
      const start = ({ made, at }: ReturnType<typeof program>, set: WebGLVertexArrayObject) => {
        gl.useProgram(made);
        gl.bindVertexArray(set);
        gl.uniform2f(at("uScreen"), w, h);
        gl.uniform1f(at("uDpr"), dpr);
        return at;
      };

      // Links and glows add light, and never more than there is room for, so where hundreds of them meet it stays soft.
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
      const drawLinks = (plain: number, strong: number) => {
        const at = start(link, linkSet.set);
        gl.uniform1f(at("uWidth"), width);
        gl.uniform1f(at("uAlpha"), plain);
        gl.uniform1f(at("uLit"), strong);
        gl.uniform1f(at("uWhite"), white);
        gl.uniform1f(at("uQuiet"), quiet);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, web.links.length);
      };
      if (links > 0) drawLinks(links, 0);
      if (glows.length) {
        start(glow, glowSet.set);
        gl.bindBuffer(gl.ARRAY_BUFFER, glowSet.buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(glows.slice(0, MOST).flat()));
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.min(MOST, glows.length));
      }
      if (gather > 0 && gather < 1) {
        const at = start(speck, speckSet.set);
        gl.uniform1f(at("uGather"), gather);
        gl.uniform1f(at("uSize"), w < 700 ? 1.9 : 2.4);
        gl.drawArrays(gl.POINTS, 0, SPECKS);
      }
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const at = start(dot, dotSet.set);
      gl.uniform1f(at("uEdge"), 1.25);
      gl.uniform3f(at("uNight"), ...NIGHT);
      gl.bindBuffer(gl.ARRAY_BUFFER, dotSet.buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, dots);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, total);
      // What's lit goes in front of the rest: first its links, so nothing cuts across them, and then the dots at their ends.
      if (lit > 0) {
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
        drawLinks(0, lit);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      }
      let some = 0;
      for (const i of inFront) front.set(dots.subarray(i * EACH, (i + 1) * EACH), some++ * EACH);
      if (some) {
        start(dot, frontSet.set);
        gl.bindBuffer(gl.ARRAY_BUFFER, frontSet.buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, front, 0, some * EACH);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, some);
      }
      gl.bindVertexArray(null);
    },
    /** Browsers only keep so many of these around, so it's given back right away. */
    release: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
  };
}
