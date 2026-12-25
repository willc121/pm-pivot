// Two Black Hawks crossing in front of the mountain, in meters, seconds and degrees.
// Seen from the plane the photo was taken from: x is right, y is up, and z comes back toward the camera.
import { photo } from "@/content/photo";

export type Vector = readonly [number, number, number];
export type Craft = {
  at: Vector;
  /** Clockwise from the direction the camera faces. */
  heading: number;
  pitch: number;
  roll: number;
  /** How far each rotor has turned, in radians. */
  main: number;
  tail: number;
};
/** Where a pixel of the whole photo is on screen: `x + u * scale` and `y + v * scale`. */
export type Fit = { x: number; y: number; scale: number };

const TURN = Math.PI * 2;
const RAD = Math.PI / 180;
const { camera } = photo;

/** Lays the photo out the way `.stage-photo` does. Its peak stays put as it grows by `push`. */
export function fit(crop: "wide" | "tall", width: number, height: number, push: number): Fit {
  const { box, peak } = photo[crop];
  const [x, y, w, h] = box;
  const [px, py] = [peak[0] / 100, peak[1] / 100];
  const scale = Math.max(width / w, height / h) * (1 + push);
  return { scale, x: width * px - (x + w * px) * scale, y: height * py - (y + h * py) * scale };
}

/** Where a point is on screen, and how many pixels a meter is there. */
export function onScreen([x, y, z]: Vector, { x: left, y: top, scale }: Fit) {
  const [sin, cos] = [Math.sin(camera.pitch * RAD), Math.cos(camera.pitch * RAD)];
  const [up, away] = [y * cos + z * sin, y * sin - z * cos];
  const meter = (camera.focal * scale) / away;
  return { x: left + camera.center[0] * scale + x * meter, y: top + camera.center[1] * scale - up * meter, meter };
}

/** They fly slightly away from the camera, so they get a little smaller as they cross. */
const HEADING = 77;
/** It's moving too, so they don't point exactly the way they seem to go. This shows their exhausts from the side. */
const CRAB = 14;
/** They lean a little to the left, away from the camera, so their upturned exhausts show against the mountain. */
const BANK = -4;
const track = { x: Math.sin(HEADING * RAD), z: -Math.cos(HEADING * RAD) };
/** The middle of the crossing. */
const MIDDLE: Vector = [-20.8, 25.9, -480];
/** The most the photo grows on its own, and the most it grows while they are in view, scrolling included. */
const [DRIFT, GROWTH] = [0.07, 1.17];
/** The second one is behind the first, on the far side and slightly higher. A little over three rotors away. */
const TRAIL = { back: 35, aside: 38, up: 4.5 };
/** How far each one reaches from its center of gravity, rotors included. */
export const REACH = { nose: 8.5, tail: 11.6, up: 5.2, down: 3.2 };

/** A point on their track, then so many meters behind it, to its left and above it. */
const place = (along: number, back = 0, aside = 0, up = 0): Vector => [
  MIDDLE[0] + track.x * (along - back) + track.z * aside,
  MIDDLE[1] + up,
  MIDDLE[2] + track.z * (along - back) - track.x * aside,
];

/** How far along the track the edge of the screen is, given where that edge falls in the photo. */
function edge(u: number) {
  const slope = (u - camera.center[0]) / camera.focal;
  return (-slope * MIDDLE[2] - MIDDLE[0]) / (track.x + slope * track.z);
}

/**
 * Works out the crossing for one window. It always starts and ends just off screen.
 * `width` and `height` are the photo's own box. On short phones that runs past the bottom of the `screen`.
 * `floor` is where the small text at the bottom starts, with the space it keeps around itself.
 */
export function crossing(crop: "wide" | "tall", width: number, height: number, screen: number, floor: number) {
  const still = fit(crop, width, height, 0);
  const from = edge(-still.x / still.scale) - REACH.nose - 4;
  const to = edge((width - still.x) / still.scale) + REACH.tail + 4;
  // Some screens cut off the photo's lower half. There they fly higher, so they stay clear of the small text even once the
  // photo has grown. Each of these is how many meters too low they'd be.
  const middle = onScreen(MIDDLE, still);
  const ends = [from, to].map((along) => onScreen(place(along), fit(crop, width, height, DRIFT)));
  const lift = Math.max(
    0,
    (middle.y - screen * 0.8) / middle.meter,
    ...ends.map(({ y, meter }) => (y - floor) / meter + REACH.down),
  );
  // The photo's plane flies the same way, so they pass more slowly than their real 120 knots.
  const seconds = crop === "tall" ? 14 : 14.5;
  const speed = (to + TRAIL.back + TRAIL.aside * 0.25 - from) / seconds;
  // Room for both of them, wherever they are, and no more pixels than the photo has. The largest screens have more.
  const { meter } = onScreen(place(from), still);
  const { widths, box } = photo[crop];
  const pixels = Math.min(window.devicePixelRatio || 1, 3, widths[widths.length - 1] / box[2] / still.scale);
  const room = { width: 68 * meter * GROWTH, height: 19 * meter * GROWTH, pixels, meter: middle.meter };
  return { from, speed, lift, seconds, room };
}
export type Crossing = ReturnType<typeof crossing>;

const wave = (t: number, period: number, phase: number) => Math.sin((t / period) * TURN + phase);

/** Both aircraft, `t` seconds after the first one starts across. Each makes its own small corrections. */
export function pair(t: number, { from, speed, lift }: Crossing): [Craft, Craft] {
  const along = from + speed * t;
  const turns = (rpm: number, phase: number) => (((t * rpm) / 60 + phase) % 1) * TURN;
  return [
    {
      at: place(along, 0.7 * wave(t, 11, 0.4), 0.5 * wave(t, 8.3, 2), lift + 0.4 * wave(t, 7.1, 1)),
      heading: HEADING + CRAB + 0.4 * wave(t, 8.9, 0.6),
      pitch: -2.6 + 0.35 * wave(t, 6.7, 2.2),
      roll: BANK + 0.9 * wave(t, 7.7, 0.2),
      main: turns(258, 0),
      tail: turns(1190, 0),
    },
    {
      at: place(
        along,
        TRAIL.back + 1.7 * wave(t, 9.4, 2.4),
        TRAIL.aside + 1.1 * wave(t, 7.9, 4),
        lift + TRAIL.up + 0.75 * wave(t, 5.9, 3.1) + 0.2 * wave(t, 3.1, 0.7),
      ),
      heading: HEADING + CRAB + 0.8 * wave(t, 7.3, 3.7),
      pitch: -2.4 + 0.55 * wave(t, 5.3, 0.9),
      roll: BANK + 1.5 * wave(t, 6.1, 5) + 0.4 * wave(t, 2.9, 1.3),
      main: turns(257.2, 0.11),
      tail: turns(1186.3, 0.3),
    },
  ];
}
