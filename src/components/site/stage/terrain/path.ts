import type { Camera, Vec3 } from "./camera";

export type Key = Partial<Camera> & { at: number };

type Channel = { at: number[]; value: number[]; slope: number[] };

/** Smooth curve through the keys that never overshoots, so the camera can't wobble. */
function channel(points: [number, number][]): Channel {
  const at = points.map((p) => p[0]);
  const value = points.map((p) => p[1]);
  const n = at.length;
  const secant = Array.from({ length: n - 1 }, (_, i) => (value[i + 1] - value[i]) / (at[i + 1] - at[i]));
  const slope = Array.from({ length: n }, (_, i) => {
    if (i === 0 || i === n - 1 || secant[i - 1] * secant[i] <= 0) return 0;
    const [a, b] = [at[i] - at[i - 1], at[i + 1] - at[i]];
    const [p, q] = [2 * b + a, b + 2 * a];
    return (p + q) / (p / secant[i - 1] + q / secant[i]);
  });
  return { at, value, slope };
}

function read({ at, value, slope }: Channel, t: number) {
  if (t <= at[0]) return value[0];
  const last = at.length - 1;
  if (t >= at[last]) return value[last];
  let i = 0;
  while (t > at[i + 1]) i++;
  const span = at[i + 1] - at[i];
  const u = (t - at[i]) / span;
  const [u2, u3] = [u * u, u * u * u];
  return (
    (2 * u3 - 3 * u2 + 1) * value[i] +
    (u3 - 2 * u2 + u) * span * slope[i] +
    (3 * u2 - 2 * u3) * value[i + 1] +
    (u3 - u2) * span * slope[i + 1]
  );
}

/** A single value that follows the scroll. */
export function curve(points: [number, number][]) {
  const c = channel(points);
  return (t: number) => read(c, t);
}

/** Each camera value moves on its own curve. A key only lists what it changes. */
export function flightPath(keys: Key[]) {
  const pick = (get: (k: Key) => number | undefined) =>
    channel(keys.flatMap((k) => (get(k) === undefined ? [] : [[k.at, get(k)!] as [number, number]])));
  const target = [0, 1, 2].map((i) => pick((k) => k.target?.[i]));
  const anchor = [0, 1].map((i) => pick((k) => k.anchor?.[i]));
  const distance = pick((k) => (k.distance === undefined ? undefined : Math.log(k.distance)));
  const pitch = pick((k) => k.pitch);
  const heading = pick((k) => k.heading);
  const focal = pick((k) => k.focal);
  const curve = pick((k) => k.curve);
  return (t: number): Camera => ({
    target: target.map((c) => read(c, t)) as Vec3,
    anchor: anchor.map((c) => read(c, t)) as [number, number],
    distance: Math.exp(read(distance, t)),
    pitch: read(pitch, t),
    heading: read(heading, t),
    focal: read(focal, t),
    curve: read(curve, t),
  });
}
