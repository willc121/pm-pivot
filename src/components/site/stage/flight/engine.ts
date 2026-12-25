// Draws the two Black Hawks on a small clear canvas that travels with them.
import { photo } from "@/content/photo";
import { blades, STRIDE, type Model } from "./model";
import { onScreen, REACH, type Craft, type Crossing, type Fit, type Vector } from "./path";
import { bladeFragment, bladeVertex, bodyFragment, bodyVertex, cover, finish } from "./shader";

const RAD = Math.PI / 180;
const STEPS = 16;
/** Everything is drawn at twice the size, then shrunk. */
const GRID = 2;
const SAMPLES = 4;
const [NEAR, FAR] = [350, 1100];

type Matrix = number[];
/** Three axes and an origin, as the columns WebGL expects. */
const frame = (x: Vector, y: Vector, z: Vector, at: Vector): Matrix => [...x, 0, ...y, 0, ...z, 0, ...at, 1];
const times = (a: Matrix, b: Matrix): Matrix =>
  b.map((_, i) => [0, 1, 2, 3].reduce((sum, k) => sum + a[(i % 4) + k * 4] * b[i - (i % 4) + k], 0));

/** The marking on the right cabin door, the one that faces the camera, and how wide it is. */
const MARKING = { at: [-1.23, 0.825, 2.565, 1], size: 0.57 };

/** In the model, x is left, y is up and z is the nose. It turns around its center of gravity. */
const GRAVITY: Vector = [0, 1.6, 2.4];
const [tilt, cant] = [3.5 * RAD, 20 * RAD];
/** How far a rotor turns while the shutter is open. The tail one is so fast that it gets less time, or it would vanish. */
const sweep = (rpm: number, shutter: number) => (rpm / 60) * 2 * Math.PI * shutter;
/** Up is the way each rotor pushes. The main one leans into the flight, and the tail one leans up. */
const rotors = [
  {
    at: frame([1, 0, 0], [0, Math.cos(tilt), Math.sin(tilt)], [0, -Math.sin(tilt), Math.cos(tilt)], [0, 3.42, 2.62]),
    turned: (craft: Craft) => craft.main,
    sweep: sweep(258, 1 / 120),
    own: [0.03, 0.031, 0.034],
  },
  {
    at: frame([Math.sin(cant), Math.cos(cant), 0], [-Math.cos(cant), Math.sin(cant), 0], [0, 0, 1], [-0.44, 3.55, -7.31]),
    turned: (craft: Craft) => craft.tail,
    sweep: sweep(1190, 1 / 280),
    own: [0.05, 0.05, 0.052],
  },
];

function pose({ at, heading, pitch, roll }: Craft): Matrix {
  const [sh, ch, sp, cp, sr, cr] = [heading, pitch, roll].flatMap((a) => [Math.sin(a * RAD), Math.cos(a * RAD)]);
  const nose: Vector = [sh * cp, sp, -ch * cp];
  const level: Vector = [-sh * sp, cp, ch * sp];
  const up: Vector = [level[0] * cr + ch * sr, level[1] * cr, level[2] * cr + sh * sr];
  const left: Vector = [level[0] * sr - ch * cr, level[1] * sr, level[2] * sr - sh * cr];
  const origin = at.map((a, i) => a - left[i] * GRAVITY[0] - up[i] * GRAVITY[1] - nose[i] * GRAVITY[2]);
  return frame(left, up, nose, origin as unknown as Vector);
}

/** The photo's camera, looking through the part of the screen the canvas covers. */
function view({ x, y, scale }: Fit, left: number, top: number, width: number, height: number): Matrix {
  const { focal, center, pitch } = photo.camera;
  const [sin, cos] = [Math.sin(pitch * RAD), Math.cos(pitch * RAD)];
  const [kx, ky] = [(2 * focal * scale) / width, (2 * focal * scale) / height];
  const ax = (2 * (x + center[0] * scale - left)) / width - 1;
  const ay = 1 - (2 * (y + center[1] * scale - top)) / height;
  const [b, c] = [(FAR + NEAR) / (FAR - NEAR), (-2 * FAR * NEAR) / (FAR - NEAR)];
  return [kx, 0, 0, 0, ax * sin, ky * cos + ay * sin, b * sin, sin, -ax * cos, ky * sin - ay * cos, -b * cos, -cos, 0, 0, c, 0];
}

function program(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const logs = (gl.getAttachedShaders(program) ?? []).map((s) => gl.getShaderInfoLog(s)).join("\n");
    throw new Error(`Flight shader failed: ${gl.getProgramInfoLog(program)} ${logs}`);
  }
  const places = new Map<string, WebGLUniformLocation | null>();
  const at = (name: string) => {
    if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
    return places.get(name)!;
  };
  return { use: () => gl.useProgram(program), at };
}

/** It gives back null where the browser can't draw it. */
export function createFlight(canvas: HTMLCanvasElement, model: Model) {
  const context = canvas.getContext("webgl2", { antialias: false, depth: false, failIfMajorPerformanceCaveat: true });
  if (!context) return null;
  const gl = context;
  const body = program(gl, bodyVertex, bodyFragment);
  const blade = program(gl, bladeVertex, bladeFragment);
  const last = program(gl, cover, finish);

  const buffer = (target: number, data: AllowSharedBufferSource) => {
    gl.bindBuffer(target, gl.createBuffer());
    gl.bufferData(target, data, gl.STATIC_DRAW);
  };
  const aircraft = gl.createVertexArray();
  gl.bindVertexArray(aircraft);
  buffer(gl.ARRAY_BUFFER, model.corners as Uint8Array<ArrayBuffer>);
  buffer(gl.ELEMENT_ARRAY_BUFFER, model.triangles as Uint16Array<ArrayBuffer>);
  for (const [i, size, type, normal, offset] of [
    [0, 3, gl.UNSIGNED_SHORT, true, 0],
    [1, 2, gl.UNSIGNED_BYTE, true, 6],
    [2, 2, gl.UNSIGNED_BYTE, true, 8],
    [3, 1, gl.UNSIGNED_BYTE, false, 10],
  ] as const) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, size, type, normal, STRIDE, offset);
  }
  const sets = [blades.main, blades.tail].map((corners) => {
    const set = gl.createVertexArray();
    gl.bindVertexArray(set);
    buffer(gl.ARRAY_BUFFER, corners);
    for (const i of [0, 1]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
    }
    return { set, count: corners.length / 6 };
  });

  // The aircraft and their blades are drawn apart, since the blades are only partly there. They share one depth.
  const [drawn, spun, solid, blurred] = [0, 1, 2, 3].map(() => gl.createFramebuffer());
  const [bodies, blurs] = [0, 1].map(() => gl.createTexture());
  const buffers = [0, 1, 2].map(() => gl.createRenderbuffer());
  let pixels = 1;
  let small = false;
  /** Sets the canvas up for one window. Sizes are in CSS pixels, each drawn with `pixels` of its own. */
  function resize({ width, height, meter, ...room }: Crossing["room"]) {
    pixels = room.pixels;
    // Where the marking is only a few pixels wide, it gets thicker arms and sits on whole pixels, or the cross would blur.
    // It's settled here, so the cross never changes on the way across.
    small = MARKING.size * meter * pixels < 6.5;
    canvas.width = Math.ceil(width * pixels);
    canvas.height = Math.ceil(height * pixels);
    canvas.style.width = `${canvas.width / pixels}px`;
    canvas.style.height = `${canvas.height / pixels}px`;
    const size = [canvas.width * GRID, canvas.height * GRID] as const;
    [gl.SRGB8_ALPHA8, gl.SRGB8_ALPHA8, gl.DEPTH_COMPONENT24].forEach((format, i) => {
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffers[i]);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, SAMPLES, format, ...size);
    });
    [drawn, spun].forEach((target, i) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, buffers[i]);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, buffers[2]);
    });
    [bodies, blurs].forEach((texture, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, ...size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, [solid, blurred][i]);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    });
  }
  const settle = (from: WebGLFramebuffer, to: WebGLFramebuffer) => {
    const [w, h] = [canvas.width * GRID, canvas.height * GRID];
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  };

  let lost = false;
  canvas.addEventListener("webglcontextlost", () => (lost = true));

  return {
    resize,
    get lost() {
      return lost;
    },
    /** `hour` is 0 at sunset, 1 at dusk and 2 at night. */
    render(pair: Craft[], fit: Fit, hour: number) {
      if (lost) return;
      const { width, height } = canvas;
      // Centered on the two of them, on whole pixels.
      const spots = pair.map(({ at }) => onScreen(at, fit));
      const middle = (low: number[], high: number[]) => (Math.min(...low) + Math.max(...high)) / 2;
      const x = middle(spots.map((s) => s.x - REACH.tail * s.meter), spots.map((s) => s.x + REACH.nose * s.meter));
      const y = middle(spots.map((s) => s.y - REACH.up * s.meter), spots.map((s) => s.y + REACH.down * s.meter));
      const left = Math.round(x * pixels - width / 2) / pixels;
      const top = Math.round(y * pixels - height / 2) / pixels;
      canvas.style.transform = `translate(${left}px, ${top}px)`;

      const eye = view(fit, left, top, width / pixels, height / pixels);
      const poses = pair.map(pose);
      const sun = Math.max(0.1, 1 - hour * 0.9);
      gl.viewport(0, 0, width * GRID, height * GRID);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.clearColor(0, 0, 0, 0);

      gl.bindFramebuffer(gl.FRAMEBUFFER, drawn);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      body.use();
      gl.bindVertexArray(aircraft);
      gl.uniformMatrix4fv(body.at("uView"), false, eye);
      gl.uniform3fv(body.at("uLow"), model.low);
      gl.uniform3fv(body.at("uSize"), model.size);
      gl.uniform1f(body.at("uSun"), sun);
      gl.uniform2fv(body.at("uArms"), small ? [0.45, 0.17] : [0.4, 0.135]);
      for (const at of poses) {
        const [x, y, , w] = times(times(eye, at), MARKING.at);
        const whole = (n: number, size: number) => (Math.floor(((n + 1) * size) / 2) + 0.5) * (2 / size) - 1 - n;
        // The last one lifts it off the curved door, by about a foot.
        gl.uniform3fv(body.at("uNudge"), small ? [whole(x / w, width), whole(y / w, height), -0.001] : [0, 0, 0]);
        gl.uniformMatrix4fv(body.at("uBody"), false, at);
        gl.drawElements(gl.TRIANGLES, model.triangles.length, gl.UNSIGNED_SHORT, 0);
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, spun);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      // Only the near side of each blade, so it covers the background once.
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.FRONT);
      blade.use();
      gl.uniformMatrix4fv(blade.at("uView"), false, eye);
      gl.uniform1f(blade.at("uSun"), sun);
      rotors.forEach((rotor, i) => {
        gl.bindVertexArray(sets[i].set);
        gl.uniform3fv(blade.at("uOwn"), rotor.own);
        pair.forEach((craft, k) => {
          gl.uniformMatrix4fv(blade.at("uHub"), false, times(poses[k], rotor.at));
          gl.uniform3f(blade.at("uSpin"), rotor.turned(craft), rotor.sweep, STEPS);
          gl.drawArraysInstanced(gl.TRIANGLES, 0, sets[i].count, STEPS * 4);
        });
      });
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      settle(drawn, solid);
      settle(spun, blurred);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, width, height);
      last.use();
      gl.uniform1i(last.at("uBodies"), 0);
      gl.uniform1i(last.at("uRotors"), 1);
      gl.uniform1f(last.at("uHour"), hour);
      // As soft as the photo is at this size.
      gl.uniform1f(last.at("uSoft"), pixels < 2.5 ? 0.9 : 1.6);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
export type Flight = NonNullable<ReturnType<typeof createFlight>>;
