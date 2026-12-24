// World units are kilometers on Hangar's chart plane: x east, y north, z up.
export type Vec3 = [number, number, number];

export type Camera = {
  /** Point on the ground that the camera orbits. */
  target: Vec3;
  /** Distance from the target. */
  distance: number;
  /** Degrees below level. 0 looks at the horizon, 90 looks straight down. */
  pitch: number;
  /** Compass heading in degrees. */
  heading: number;
  /** Focal length as a multiple of the viewport's reference size. */
  focal: number;
  /** Where the target sits on screen, 0 to 1 from the top left. */
  anchor: [number, number];
  /** Earth curvature, 1 at eye level and 0 once the view is a flat chart. */
  curve: number;
};

export type Viewport = { width: number; height: number; unit: number };

export type Projection = {
  eye: Vec3;
  right: Vec3;
  up: Vec3;
  forward: Vec3;
  /** Focal length in CSS pixels. */
  focal: number;
  center: [number, number];
  matrix: Float32Array;
  curve: number;
};

const RAD = Math.PI / 180;
/** Twice the effective earth radius in km, including standard refraction. */
export const EARTH = 14860;

export function projection(camera: Camera, view: Viewport): Projection {
  const p = camera.pitch * RAD;
  const h = camera.heading * RAD;
  const [sp, cp, sh, ch] = [Math.sin(p), Math.cos(p), Math.sin(h), Math.cos(h)];
  const forward: Vec3 = [sh * cp, ch * cp, -sp];
  const right: Vec3 = [ch, -sh, 0];
  const up: Vec3 = [sh * sp, ch * sp, cp];
  const { target, distance } = camera;
  const eye: Vec3 = [
    target[0] - forward[0] * distance,
    target[1] - forward[1] * distance,
    target[2] - forward[2] * distance,
  ];
  const focal = camera.focal * view.unit;
  const center: [number, number] = [camera.anchor[0] * view.width, camera.anchor[1] * view.height];

  const near = Math.max(0.6, Math.min(distance * 0.12, eye[2] * 0.25));
  const far = Math.max(420, distance * 2.6 + 260);
  const sx = (2 * focal) / view.width;
  const sy = (2 * focal) / view.height;
  const ox = (2 * center[0]) / view.width - 1;
  const oy = 1 - (2 * center[1]) / view.height;
  const a = (far + near) / (far - near);
  const b = (-2 * far * near) / (far - near);
  const dot = (v: Vec3) => v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2];
  const [dr, du, df] = [-dot(right), -dot(up), -dot(forward)];
  const m = new Float32Array(16);
  for (let i = 0; i < 3; i++) {
    m[i * 4] = sx * right[i] + ox * forward[i];
    m[i * 4 + 1] = sy * up[i] + oy * forward[i];
    m[i * 4 + 2] = a * forward[i];
    m[i * 4 + 3] = forward[i];
  }
  m[12] = sx * dr + ox * df;
  m[13] = sy * du + oy * df;
  m[14] = a * df + b;
  m[15] = df;
  return { eye, right, up, forward, focal, center, matrix: m, curve: camera.curve };
}

/** World position to CSS pixels. Matches the vertex shader, including curvature. */
export function toScreen(p: Projection, point: Vec3): { x: number; y: number; depth: number } {
  const dx = point[0] - p.eye[0];
  const dy = point[1] - p.eye[1];
  const dz = point[2] - (p.curve * (dx * dx + dy * dy)) / EARTH - p.eye[2];
  const depth = dx * p.forward[0] + dy * p.forward[1] + dz * p.forward[2];
  const x = dx * p.right[0] + dy * p.right[1] + dz * p.right[2];
  const y = dx * p.up[0] + dy * p.up[1] + dz * p.up[2];
  return { x: p.center[0] + (p.focal * x) / depth, y: p.center[1] - (p.focal * y) / depth, depth };
}
