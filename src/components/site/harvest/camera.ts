import { ADVANCE, ASPECT, ROW, type Fitted } from "./letters";
import { ease, mix, ramp } from "./math";
import type { Point, View } from "./view";

/** The shot, in seconds after Send. The camera backs off to the copy, rises away from the wall, then lands. */
const PULL = [0.7, 2.5] as const;
/** The message gets selected, the way text does when someone copies it. */
export const COPY = [2.2, 2.55, 3] as const;
const RISE = [2.6, 4.9] as const;
export const LAND = [5.35, 7.4] as const;
/** When the year comes in, and when the camera has stopped. */
export const READY = 7.05;
export const END = 7.5;
/** What's said along the way. */
export const lines = [
  { from: 0.95, to: 2.1, words: "It’s scrambled before it’s sent." },
  { from: 2.1, to: 3.4, words: "Someone could save a copy anyway." },
  { from: 3.4, to: 5.05, words: "And everyone else’s." },
  { from: 5.2, to: 7.05, words: "Yours was scrambled two ways, old and new." },
];
/** How far the wall leans back and turns in the wide shot. */
const LEAN = (61 * Math.PI) / 180;
const TURN = (-11 * Math.PI) / 180;

/** What the camera follows: the message, how much bigger than the wall it ends up, and where. */
type Subject = { block: Fitted; grow: number; spots: Point[] };
export type Camera = ReturnType<typeof pose>;

/**
 * The camera `clock` seconds into the shot. Lengths are in device pixels. `settled` is how long it has been still, and
 * `detail` is how many places the wide shot looks at for each pixel.
 */
export function pose(view: View, { block, grow, spots }: Subject, clock: number, settled: number, detail: number) {
  const { w, h, dpr, cell, row, seam, stacked, edge, type } = view;
  const rise = ease(ramp(clock, ...RISE));
  const land = ease(ramp(clock, ...LAND));
  const done = clock >= LAND[1];

  // How wide a letter is, at each stop.
  const typed = block.size * ADVANCE * dpr;
  const copied = Math.min(typed * 0.62, (w * (stacked ? 0.66 : 0.36) * dpr) / block.columns);
  const wide = (w / (stacked ? 520 : 1250)) * dpr;
  const close = cell * dpr;
  let zoom = mix(Math.log(typed), Math.log(copied), ease(ramp(clock, ...PULL))) - 0.1 * ramp(clock, PULL[1] - 0.9, RISE[0] + 0.9);
  zoom = mix(zoom, Math.log(wide), rise) - 0.12 * ramp(clock, RISE[1] - 1, LAND[0] + 0.6);
  const size = done ? close : Math.exp(mix(zoom, Math.log(close), land));

  // It leans the wall back on the way up, keeps turning at the top, and comes down straight.
  const lean = ease(ramp(clock, RISE[0], RISE[1])) * (1 - ease(ramp(clock, LAND[0], LAND[1] - 0.3)));
  const tilt = LEAN * lean;
  const spin = TURN * lean * (1 - 0.45 * ramp(clock, RISE[1] - 1.4, LAND[1]));

  const middle: Point = [(w / 2) * dpr, h * (stacked ? 0.43 : 0.47) * dpr];
  const from = [
    (edge + (block.columns * block.size * ADVANCE) / 2) * dpr,
    (type.top + (block.rows * block.size * ROW) / 2) * dpr,
  ];
  const off = done ? 0 : Math.max(0, (size - wide) / (typed - wide)) * (1 - rise);
  const place = (spot: Point, axis: 0 | 1) => mix(mix(middle[axis], from[axis], off), Math.round(spot[axis] * dpr), land);
  const seen = (Math.hypot(w, h) * 0.5 * dpr) / size;
  return {
    /** A letter's width, and a row's height. */
    size,
    row: done ? row * dpr : size * ASPECT,
    grow: mix(1, grow, land),
    /** The middle of each side. */
    at: spots.map((spot): Point => [place(spot, 0), place(spot, 1)]),
    land,
    done,
    middle,
    /** Sine and cosine. */
    tilt: [Math.sin(tilt), Math.cos(tilt)],
    spin: [Math.sin(spin), Math.cos(spin)],
    /** One over the focal length. */
    lens: 1 / (h * 1.15 * dpr),
    seam: mix(middle[stacked ? 1 : 0], seam * dpr, land),
    /** Half the empty strip between the sides. */
    gap: 2.2 * close * land,
    /** How far out the lines have lit up, in letters. */
    reveal: seen * (3.2 * ramp(clock, 2.55, 4.3) ** 1.7 + 80 * ramp(clock, 3.4, 5) ** 4),
    light: mix(1.6, 1, land),
    samples: size < 3.2 * dpr && !done ? Math.min(detail, dpr > 1.5 ? 2 : 4) : 1,
    clear: ramp(land, 0.1, 0.5),
    /** 1 once letters line up with the screen's own pixels. */
    exact: done ? ease(ramp(settled, 0, 0.3)) : 0,
  };
}

/** Moves the canvas's origin to a point on the wall, and leans it the way the wall leans there. */
export function standOn(g: CanvasRenderingContext2D, { middle, tilt, spin, lens }: Camera, [x, y]: Point) {
  const [st, ct] = tilt;
  const [ss, cs] = spin;
  const [dx, dy] = [x - middle[0], y - middle[1]];
  const down = ss * dx + cs * dy;
  const far = 1 - down * lens * st;
  g.setTransform(
    cs / far,
    (ss * ct) / far,
    -ss / far,
    (cs * ct) / far,
    middle[0] + (cs * dx - ss * dy) / far,
    middle[1] + (down * ct) / far,
  );
}
