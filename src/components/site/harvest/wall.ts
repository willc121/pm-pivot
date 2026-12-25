import { threads } from "@/content/messages";
import { ADVANCE, ASPECT, CIPHER, cipherChar, LIFT, SYMBOLS } from "./letters";
import { random, shuffle } from "./math";

/** One wall is SIZE x SIZE letters, with the visitor's message at its middle. It repeats beyond that. */
export const SIZE = 512;
const MASK = SIZE - 1;

/** Everything the wall can draw. 0 is an empty cell and 1 is a space inside a message. */
const glyphs = ["", " ", ...new Set([...CIPHER, ...SYMBOLS, ...threads.flat().join("")].filter((c) => c !== " "))];
const glyphOf = new Map(glyphs.map((c, i) => [c, i]));
const indexOf = (c: string) => glyphOf.get(c)!;

/** Lines are kept in pages, with a margin between them. In letters. */
const PAGE = { width: 128, height: 64, x: 60, y: 30 };
type Size = { x: number; y: number };
type Plan = { hole: Size; tight: Size; edge: { left?: number; right?: number } };

/**
 * Lays messages out in pages. The visitor's message sits in the middle of the first page, in a space of `tight`. Lines in
 * the bigger `hole` around it are there for the wide shot and leave when the message comes forward.
 * `edge` is where the first page ends early, so a message is never cut off at the seam or the side of the screen.
 * Returns the letters (which get encrypted) and where each message starts and ends (which decides how it moves). Yields
 * along the way, so the work can be spread out.
 */
export function* layOut({ hole, tight, edge }: Plan): Generator<void, { letters: Uint8Array; place: Uint8Array }> {
  const letters = new Uint8Array(SIZE * SIZE);
  const place = new Uint8Array(SIZE * SIZE * 2);
  const deal = () => {
    const pile: string[][] = [];
    return () => {
      if (pile.length < 30) pile.push(...shuffle(threads.slice()));
      return pile;
    };
  };
  const [seen, unseen] = [deal(), deal()];
  const put = (row: number, x: number, text: string) => {
    const y = (row & MASK) * SIZE;
    for (let i = 0; i < text.length; i++) {
      const at = y + ((x + i) & MASK);
      letters[at] = indexOf(text[i]);
      place[at * 2] = i;
      place[at * 2 + 1] = text.length;
    }
    return x + text.length + 3 + random(3);
  };
  /** Fills a stretch from left to right with whole messages, and returns where it stopped. `cut` is for lines nobody gets close to. */
  const fill = (row: number, from: number, to: number, pile: () => string[][], cut = false) => {
    let x = from;
    while (x < to - 1) {
      const list = pile();
      const room = to - x;
      let pick = cut ? 0 : list.findIndex((thread) => thread[0].length <= room);
      if (!cut && room < 64) {
        // Close to the end, take whatever leaves the least space.
        let least = Infinity;
        list.forEach((thread, i) => {
          const left = room - thread.reduce((sum, text) => sum + text.length + 3, -3);
          if (left >= 0 && left < least) [least, pick] = [left, i];
        });
      }
      if (pick < 0) break;
      for (const text of list.splice(pick, 1)[0]) {
        if (x >= to - 1 || (!cut && x + text.length > to)) break;
        x = put(row, x, text.slice(0, to - x));
      }
    }
    return x;
  };
  // The first page is dealt first, from its middle out, so nothing near the visitor's message repeats.
  const left = edge.left ?? -PAGE.x;
  const right = edge.right ?? PAGE.x;
  const inside = Math.min(hole.x - 2, PAGE.x);
  for (let i = 0; i < PAGE.y * 2; i++) {
    const row = i % 2 ? (i - 1) / 2 : -i / 2 - 1;
    // Past the edges, for the wide shot.
    if (left > -PAGE.x) fill(row, -PAGE.x, left - 3, unseen, true);
    const pad = (x: number) => right < PAGE.x && fill(row, Math.max(x, right + 3), PAGE.x, unseen, true);
    if (row < -hole.y || row >= hole.y) {
      pad(fill(row, left, right, seen));
      continue;
    }
    const x = Math.max(-hole.x, fill(row, left, -hole.x, seen));
    if (row >= -tight.y && row < tight.y) {
      fill(row, x, -tight.x, unseen, true);
      fill(row, tight.x, inside, unseen, true);
    } else fill(row, x, inside, unseen, true);
    pad(fill(row, hole.x, right, seen));
  }
  for (let down = 0; down < SIZE; down += PAGE.height) {
    yield;
    for (let across = 0; across < SIZE; across += PAGE.width) {
      if (!down && !across) continue;
      // Paragraphs of different widths, and some pages that end early.
      const width = PAGE.x * 2 - (random(3) ? 0 : 20 + random(44));
      const last = random(5) ? PAGE.y : random(PAGE.y * 2 - 16) + 16 - PAGE.y;
      for (let row = -PAGE.y, more = random(12); row < last; row++, more--) {
        if (more < 0) {
          more = 2 + random(14);
          continue;
        }
        const ragged = more ? random(7) : random(width - 14);
        fill(down + row, across - PAGE.x, across - PAGE.x + width - ragged, unseen, true);
      }
    }
  }
  return { letters, place };
}

const vertex = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const fragment = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;
precision highp sampler2DArray;
out vec4 color;

// Lengths are in device pixels unless they say otherwise.
uniform vec2 uView;
uniform float uDpr;
uniform vec2 uCell;        // one letter's width and height
uniform float uNear;       // a letter's width when the wall is close enough to read
uniform vec2 uAt[2];       // the middle of each side
uniform vec2 uMiddle;      // where the camera looks
uniform vec2 uTilt;        // sine and cosine of how far the wall leans back
uniform vec2 uSpin;        // and how far it turns
uniform float uLens;       // one over the focal length
uniform vec2 uHole;        // half the space around the visitor's message, in letters
uniform float uClear;      // 1 once the lines in that space are gone
uniform float uStacked;
uniform vec2 uSeam;        // where the sides meet, and half the empty strip there
uniform float uOpen;       // how far the two sides have come apart, 0 to 1
uniform float uReveal;     // how far from the middle the lines are lit, in letters
uniform float uLight;
uniform float uTime;
uniform float uPhase;      // moves faster as the years pass
uniform float uRestless;   // 0 to 1
uniform float uHush;       // 1 when the wall goes dark for the attempt
uniform float uWave[2];    // seconds since the attempt started on each side
uniform float uOpened[2];  // 1 if it worked there
uniform float uReach;      // from the middle of a side to its farthest corner
uniform float uGone;       // 1 once every letter has left
uniform float uSamples;
uniform float uExact;      // 1 when letters line up with device pixels
uniform vec4 uFade;        // top start and end, bottom start and end
uniform uint uSymbols[24];
uniform uint uPoint;

uniform sampler2DArray uLarge;
uniform sampler2DArray uSharp;
uniform sampler2DArray uFar;
uniform usampler2D uNoise;
uniform usampler2D uPlain;
uniform usampler2D uPlace;
uniform sampler2D uLuck;
uniform sampler2D uCloud;

const vec3 NIGHT = vec3(7.0, 9.0, 13.0) / 255.0;
const vec3 BONE = vec3(244.0, 244.0, 241.0) / 255.0;
const vec3 STEEL = vec3(156.0, 166.0, 180.0) / 255.0;
const vec3 SIGNAL = vec3(244.0, 112.0, 47.0) / 255.0;
const vec2 PAGE = vec2(${PAGE.width}.0, ${PAGE.height}.0);

uvec3 shake(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
vec3 unit(uvec3 v) { return vec3(v >> 8u) / 16777216.0; }
/** When the attempt gets somewhere, from how far that is. */
float arrival(float dist) { return 0.34 + 0.95 * pow(dist, 0.82); }

float ink(uint glyph, vec2 f, vec2 grain, ivec2 texel) {
  if (glyph < 2u) return 0.0;
  float sharp = uExact > 0.0 ? texelFetch(uSharp, ivec3(texel, int(glyph)), 0).r : 0.0;
  if (uExact >= 1.0) return sharp;
  float a = textureGrad(uLarge, vec3(f, float(glyph)), vec2(grain.x, 0.0), vec2(0.0, grain.y)).r;
  a = clamp((a - 0.5) * max(1.0, uCell.x / 64.0) + 0.5, 0.0, 1.0);
  // From far enough away a line of letters is a dash.
  float dash = smoothstep(0.24 - grain.y * 0.5, 0.24 + grain.y * 0.5, f.y) * smoothstep(0.76 + grain.y * 0.5, 0.76 - grain.y * 0.5, f.y) * 0.32;
  return mix(mix(a, dash, smoothstep(0.35, 0.9, grain.x)), sharp, uExact);
}

vec3 shade(vec2 px) {
  // From the screen onto the wall, which leans back in the wide shot.
  vec2 q = px - uMiddle;
  float depth = uTilt.y + q.y * uLens * uTilt.x;
  if (depth < 0.02) return NIGHT;
  float down = q.y / depth;
  float far = 1.0 - down * uLens * uTilt.x;
  vec2 on = uMiddle + mat2(uSpin.y, -uSpin.x, uSpin.x, uSpin.y) * vec2(q.x * far, down);
  /** How much of a letter one pixel covers. */
  vec2 grain = vec2(far, uTilt.y / (depth * depth)) / uCell;

  float across = uStacked > 0.5 ? on.y : on.x;
  float along = uStacked > 0.5 ? on.x : on.y;
  // Until the sides come apart there's only one wall.
  int side = across < uSeam.x || uOpen <= 0.0 ? 0 : 1;
  vec2 from = on - uAt[side];
  vec2 p = from / uCell;
  ivec2 cell = ivec2(floor(p));
  vec2 f = p - vec2(cell);
  ivec2 texel = ivec2(from - vec2(cell) * uCell);
  float fromSeam = abs(across - uSeam.x);

  ivec2 page = ivec2(floor((p + PAGE * 0.5) / PAGE));
  vec3 leaf = vec3(0.5);
  float sheet = 0.62;
  if (page != ivec2(0)) {
    // Pages brighten and dim, each in its own time.
    leaf = unit(shake(uvec3(page + 65536, 29)));
    float beat = uTime * 0.6 + leaf.y * 9.0;
    sheet = mix(unit(shake(uvec3(page + 65536, uint(beat)))).x, unit(shake(uvec3(page + 65536, uint(beat) + 1u))).x, smoothstep(0.5, 1.0, fract(beat)));
  }
  vec2 world = p * vec2(1.0, ${ASPECT.toFixed(4)});
  float cloud = texture(uCloud, world / 610.0 + vec2(uTime * 0.0035, uTime * 0.0021)).r * 0.6
              + texture(uCloud, world / 170.0 - vec2(uTime * 0.011, uTime * 0.006)).r * 0.4;
  cloud = smoothstep(0.22, 0.78, cloud);
  float distant = clamp(log2(max(uNear * grain.x, 1.0)) / 3.0, 0.0, 1.0);
  float glow = mix(mix(0.5, 1.45, cloud), 0.95, distant * 0.75) * mix(0.34, 2.0 - 0.75 * distant, sheet * sheet * sheet) * 1.06;
  // Small text covers less of each pixel, so it needs more light to look like the same wall.
  float light = uLight * clamp(pow(uNear * grain.x, 0.72), 1.0, 7.0) * exp(-max(far - 1.0, 0.0) * 0.46);

  vec3 tone = STEEL;
  float letter = 0.0;
  // The letters repeat after a few pages. The first page has the visitor's message in it, so its copies show another page.
  int turn = page != ivec2(0) && (page.x & ${SIZE / PAGE.width - 1}) == 0 && (page.y & ${SIZE / PAGE.height - 1}) == 0 ? ${PAGE.width} : 0;
  float coarse = smoothstep(0.3, 0.75, grain.y);
  if (coarse > 0.0) {
    // Too far away for letters. Each line is only as bright as it looks from here.
    float lit = smoothstep(0.0, 0.3, uReveal * (0.62 + 0.3 * leaf.z) / max(length(world), 1.0) - 0.8);
    letter = coarse * textureGrad(uFar, vec3((p + vec2(float(turn), -0.25)) / ${SIZE}.0, float(side)), vec2(grain.x / ${SIZE}.0, 0.0), vec2(0.0, grain.y / ${SIZE}.0)).r * 0.72 * glow * lit * (1.0 - uGone);
  }
  if (coarse < 1.0 && fromSeam > uSeam.y) {
    ivec2 at = ivec2((cell.x + turn) & ${MASK}, (cell.y & ${MASK}) + side * ${SIZE});
    uvec2 place = texelFetch(uPlace, at, 0).rg;
    if (place.g > 0u) {
      float pos = float(place.r), len = float(place.g);
      int first = cell.x - int(place.r);
      // One roll for the whole message, and one for each letter.
      vec3 who = texelFetch(uLuck, ivec2((first + turn) & ${MASK}, at.y), 0).rgb;
      vec3 self = texelFetch(uLuck, ivec2(at.x, (at.y + 256) & ${SIZE * 2 - 1}), 0).gbr;
      uvec3 nowBits = shake(uvec3(uvec2(cell + 65536), uint(uPhase + self.x * 7.0) * 2u + uint(side)));
      vec3 now = unit(nowBits);

      // Encrypted. Every letter is a real encrypted byte, and a restless one shows a different real byte.
      bool moved = now.x < mix(0.03, 0.86, uRestless);
      ivec2 other = ivec2(int(nowBits.y >> 7u) & ${MASK}, (int(nowBits.z >> 7u) & ${MASK}) + side * ${SIZE});
      uint glyph = texelFetch(uNoise, moved ? other : at, 0).r;
      float shine = mix(0.24, 0.66, who.x * who.x) * glow;
      if (moved) shine *= mix(1.0, 0.55 + now.y * 1.5, uRestless);
      shine *= 1.0 - 0.72 * uHush;

      if (uWave[side] > 0.0) {
        // The attempt spreads out from the visitor's message, one line at a time.
        float dist = length(vec2(clamp(0.0, float(first), float(first) + len), float(cell.y) + 0.5) * uCell) / uReach;
        float since = uWave[side] - arrival(dist) - who.y * 0.09;
        vec3 flick = unit(shake(uvec3(uvec2(cell + 65536), uint(uTime * 26.0 + self.y * 9.0) * 2u + 1u)));
        uint symbol = uSymbols[int(flick.x * 24.0)];
        if (uOpened[side] > 0.5) {
          float settles = 0.1 + pos * 0.0085 + self.z * 0.05;
          if (since > 0.0) {
            float heat = exp(-max(since - settles * 0.5, 0.0) * 4.2);
            tone = mix(BONE, SIGNAL, heat * 0.94);
            // Afterward it lights up a message here and there, as if someone is reading through them.
            float turn = uTime * 0.17 + who.z * 7.0;
            float reading = step(0.9, unit(shake(uvec3(first + 65536, cell.y + 65536, uint(turn) + 977u))).x) * smoothstep(0.0, 0.05, fract(turn)) * smoothstep(1.0, 0.6, fract(turn));
            shine = mix(mix(mix(0.5, 0.84, who.x) * mix(0.8, 1.06, cloud), 1.1, reading), 1.25, heat);
            glyph = since > settles ? texelFetch(uPlain, at, 0).r : symbol;
          }
        } else if (since > 0.0) {
          // It starts the same way here, and dies out.
          float push = exp(-dist * 3.6) * smoothstep(0.62, 0.05, since) * 1.5;
          if (flick.y < push) {
            glyph = symbol;
            tone = SIGNAL;
            shine = max(shine, min(push * 1.3, 1.1));
          }
        }
      }

      if (uGone > 0.0) {
        // The wall comes apart: each letter shrinks to a point, in its own time, and goes.
        float stays = smoothstep(self.x * 0.78 + 0.22, self.x * 0.78, uGone);
        if (stays < 0.72) glyph = uPoint;
        shine *= stays;
      }

      // Whole lines light up, the closest ones first.
      float away = length(vec2(float(first) + len * 0.5, (float(cell.y) + 0.5) * ${ASPECT.toFixed(4)}));
      float lit = smoothstep(0.0, 0.22, uReveal * (1.0 - 0.45 * who.z - 0.25 * leaf.z) / max(away, 1.0) - 0.8);
      if (lit > 0.0 && lit < 0.75) glyph = uSymbols[now.y > lit ? int(nowBits.z % 24u) : 4];
      if (all(lessThan(abs(vec2(cell) + 0.5), uHole))) lit *= 1.0 - uClear;
      letter += (1.0 - coarse) * ink(glyph, f, grain, texel) * shine * lit;
    }
  }
  letter *= light;

  float seam = smoothstep(0.5 * uDpr + 0.5, 0.5 * uDpr - 0.5, fromSeam) * 0.2 * uOpen * (1.0 - uGone);
  vec3 edge = BONE;
  if (uOpened[0] > 0.5 && uWave[0] > 0.0) {
    // The wave reaches the line between the sides, runs along it, and stops there.
    vec2 off = (uStacked > 0.5 ? vec2(along, uSeam.x) : vec2(uSeam.x, along)) - uAt[0];
    float hit = uWave[0] - arrival(length(off) / uReach);
    float glint = smoothstep(0.0, 0.05, hit) * exp(-max(hit, 0.0) * 3.0);
    seam = max(seam, smoothstep(1.4 * uDpr, 0.5 * uDpr, fromSeam) * glint);
    edge = mix(BONE, SIGNAL, glint);
  }
  float shown = smoothstep(uFade.x, uFade.y, px.y) * smoothstep(uFade.w, uFade.z, px.y);
  return mix(NIGHT, letter > seam ? tone : edge, clamp(max(letter, seam) * shown, 0.0, 1.0));
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uView.y - gl_FragCoord.y);
  vec3 sum = vec3(0.0);
  // The wide shot has more than one letter to a pixel, so it looks at each pixel in a few places.
  if (uSamples < 1.5) sum = shade(px);
  else if (uSamples < 2.5) sum = (shade(px + vec2(-0.25, -0.25)) + shade(px + vec2(0.25, 0.25))) / 2.0;
  else sum = (shade(px + vec2(-0.375, -0.125)) + shade(px + vec2(0.125, -0.375)) + shade(px + vec2(0.375, 0.125)) + shade(px + vec2(-0.125, 0.375))) / 4.0;
  color = vec4(sum, 1.0);
}`;

/** Soft, tiling noise, for light drifting over the wall. */
function clouds(size = 128) {
  const sum = new Float32Array(size * size);
  for (let step = 32, weight = 1; step >= 4; step /= 2, weight *= 0.5) {
    const n = size / step;
    const grid = Float32Array.from({ length: n * n }, Math.random);
    const ease = (t: number) => t * t * (3 - 2 * t);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const [gx, gy] = [Math.floor(x / step), Math.floor(y / step)];
        const [tx, ty] = [ease((x % step) / step), ease((y % step) / step)];
        const g = (i: number, j: number) => grid[((gy + j) % n) * n + ((gx + i) % n)];
        sum[y * size + x] += weight * ((g(0, 0) * (1 - tx) + g(1, 0) * tx) * (1 - ty) + (g(0, 1) * (1 - tx) + g(1, 1) * tx) * ty);
      }
  }
  const [low, high] = [sum.reduce((a, b) => Math.min(a, b)), sum.reduce((a, b) => Math.max(a, b))];
  return Uint8Array.from(sum, (v) => ((v - low) / (high - low)) * 255);
}

/** Draws every letter once, `width` by `height` pixels each, stacked for a texture array. */
function drawGlyphs(width: number, height: number, family: string) {
  const sheet = document.createElement("canvas");
  const columns = 12;
  [sheet.width, sheet.height] = [width * columns, height * Math.ceil(glyphs.length / columns)];
  const g = sheet.getContext("2d", { willReadFrequently: true })!;
  const em = width / ADVANCE;
  g.font = `${em}px ${family}`;
  g.fillStyle = "#fff";
  const baseline = Math.round(em * LIFT);
  const place = (i: number) => [(i % columns) * width, Math.floor(i / columns) * height];
  glyphs.forEach((c, i) => {
    const [x, y] = place(i);
    g.save();
    g.beginPath();
    g.rect(x, y, width, height);
    g.clip();
    g.fillText(c, x, y + baseline);
    g.restore();
  });
  const { data } = g.getImageData(0, 0, sheet.width, sheet.height);
  const out = new Uint8Array(width * height * glyphs.length);
  for (let i = 2, o = 2 * width * height; i < glyphs.length; i++) {
    const [left, top] = place(i);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) out[o++] = data[((top + y) * sheet.width + left + x) * 4 + 3];
  }
  return out;
}

type Uniforms = Record<string, number | number[] | number[][]>;
export type Wall = NonNullable<ReturnType<typeof createWall>>;

/** Returns null if this browser can't draw it. */
export function createWall(canvas: HTMLCanvasElement, family: string) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const program = gl.createProgram()!;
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
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindVertexArray(gl.createVertexArray());
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

  const at: Record<string, WebGLUniformLocation | null> = {};
  const uniform = (name: string) => (at[name] ??= gl.getUniformLocation(program, name));
  const textures: Record<string, { unit: number; id: WebGLTexture }> = {};
  const slot = (name: string, target: number) => {
    const unit = Object.keys(textures).length;
    const texture = (textures[name] ??= { unit, id: gl.createTexture()! });
    gl.activeTexture(gl.TEXTURE0 + texture.unit);
    gl.bindTexture(target, texture.id);
    gl.uniform1i(uniform(name), texture.unit);
  };
  const filter = (target: number, min: number, mag: number, wrap: number) => {
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, mag);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, wrap);
  };

  const array = gl.TEXTURE_2D_ARRAY;
  const [bigW, bigH] = [64, Math.round(64 * ASPECT)];
  slot("uLarge", array);
  gl.texImage3D(array, 0, gl.R8, bigW, bigH, glyphs.length, 0, gl.RED, gl.UNSIGNED_BYTE, drawGlyphs(bigW, bigH, family));
  gl.generateMipmap(array);
  filter(array, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE);
  slot("uLuck", gl.TEXTURE_2D);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, SIZE, SIZE * 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, Uint8Array.from({ length: SIZE * SIZE * 8 }, () => random(256)));
  filter(gl.TEXTURE_2D, gl.NEAREST, gl.NEAREST, gl.CLAMP_TO_EDGE);
  slot("uCloud", gl.TEXTURE_2D);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 128, 128, 0, gl.RED, gl.UNSIGNED_BYTE, clouds());
  filter(gl.TEXTURE_2D, gl.LINEAR, gl.LINEAR, gl.REPEAT);
  for (const [name, internal] of [
    ["uNoise", gl.R8UI],
    ["uPlain", gl.R8UI],
    ["uPlace", gl.RG8UI],
  ] as const) {
    slot(name, gl.TEXTURE_2D);
    gl.texStorage2D(gl.TEXTURE_2D, 1, internal, SIZE, SIZE * 2);
    filter(gl.TEXTURE_2D, gl.NEAREST, gl.NEAREST, gl.CLAMP_TO_EDGE);
  }
  slot("uFar", array);
  gl.texStorage3D(array, 11, gl.R8, SIZE, SIZE * 2, 2);
  filter(array, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.REPEAT);
  const sideways = gl.getExtension("EXT_texture_filter_anisotropic");
  if (sideways) gl.texParameteri(array, sideways.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(sideways.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  gl.uniform1uiv(uniform("uSymbols"), [...SYMBOLS].slice(0, 24).map((c) => indexOf(c)));
  gl.uniform1ui(uniform("uPoint"), indexOf("."));

  const upload = (name: string, side: number, format: number, data: Uint8Array) => {
    slot(name, gl.TEXTURE_2D);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, side * SIZE, SIZE, SIZE, format, gl.UNSIGNED_BYTE, data);
  };
  const cipherGlyphs = Uint8Array.from({ length: 256 }, (_, byte) => indexOf(cipherChar(byte)));
  let sharp = 0;

  return {
    /** What someone saved: encrypted bytes, and how long each line is. */
    *save(side: number, sealed: Uint8Array, place: Uint8Array): Generator<void, void> {
      const noise = new Uint8Array(SIZE * SIZE);
      for (let i = 0; i < noise.length; i++) noise[i] = cipherGlyphs[sealed[i]];
      upload("uNoise", side, gl.RED_INTEGER, noise);
      upload("uPlace", side, gl.RG_INTEGER, place);
      upload("uPlain", side, gl.RED_INTEGER, new Uint8Array(SIZE * SIZE));
      yield;
      // The same lines from far away: one dot per letter, with dark between the lines.
      const far = new Uint8Array(SIZE * SIZE * 2);
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0, bright = 90; x < SIZE; x++) {
          const i = y * SIZE + x;
          if (!place[i * 2 + 1]) continue;
          if (!place[i * 2]) bright = 80 + 175 * Math.random() ** 2.2;
          far[y * SIZE * 2 + x] = bright * (0.35 + 0.65 * Math.random());
        }
        if (y % 128 === 127) yield;
      }
      slot("uFar", array);
      gl.texSubImage3D(array, 0, 0, 0, side, SIZE, SIZE * 2, 1, gl.RED, gl.UNSIGNED_BYTE, far);
      if (side) gl.generateMipmap(array);
    },
    /** What came out of a copy that opened. */
    open(side: number, letters: Uint8Array) {
      upload("uPlain", side, gl.RED_INTEGER, letters);
    },
    /** Letters drawn at exactly the size they're read at. */
    sharpen(width: number, height: number) {
      if (sharp === width) return;
      sharp = width;
      slot("uSharp", array);
      gl.texImage3D(array, 0, gl.R8, width, height, glyphs.length, 0, gl.RED, gl.UNSIGNED_BYTE, drawGlyphs(width, height, family));
      filter(array, gl.NEAREST, gl.NEAREST, gl.CLAMP_TO_EDGE);
    },
    clear() {
      gl.clearColor(7 / 255, 9 / 255, 13 / 255, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    },
    draw(values: Uniforms) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uniform("uView"), canvas.width, canvas.height);
      for (const [name, value] of Object.entries(values)) {
        const where = uniform(name);
        if (typeof value === "number") gl.uniform1f(where, value);
        else if (name === "uAt") gl.uniform2fv(where, value.flat());
        else if (name === "uWave" || name === "uOpened") gl.uniform1fv(where, value as number[]);
        else if (value.length === 4) gl.uniform4fv(where, value as number[]);
        else gl.uniform2fv(where, value as number[]);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    /** Hands the graphics memory back when the visitor leaves the page. */
    release() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
