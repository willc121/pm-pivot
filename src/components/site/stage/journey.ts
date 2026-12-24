// Where the camera is and what the map shows at every scroll position, for both pages.
// Positions are in screen heights from the top of the page.
import { mix, sites, times } from "./mission";
import type { Camera, Vec3, Viewport } from "./terrain/camera";
import type { Look } from "./terrain/engine";
import { curve, flightPath, type Key } from "./terrain/path";

export type Shot = {
  camera: Camera;
  look: Look;
  map: {
    /** Mission clock, in minutes. */
    now: number;
    /** 0 hides the labels, 1 shows them. */
    shown: number;
    /** 0 is the pickup leg with the two Black Hawks, 1 is the whole route with the C-130. */
    wide: number;
  };
};
/** The part of the screen the route has to fit in. */
export type Frame = { x: number; y: number; width: number; height: number };

/** Opening words hold still while the camera moves, then they are gone. The idle drift stops with them. */
export const headlineOut = [0.05, 0.34] as const;

const RAD = Math.PI / 180;
export const isPortrait = (width: number, height: number) => width / height < 0.8;

/** Sizes the reference frame like `object-fit: cover`, so the still and the live view line up. */
export function viewport(width: number, height: number): Viewport {
  const [w, h] = isPortrait(width, height) ? [390, 844] : [1440, 900];
  return { width, height, unit: Math.max(width / w, height / h) * w };
}

/** The camera given where it stands instead of what it looks at. */
function standing(eye: Vec3, heading: number, distance: number): Vec3 {
  return [eye[0] + Math.sin(heading * RAD) * distance, eye[1] + Math.cos(heading * RAD) * distance, eye[2]];
}

export function opening(view: Viewport): Camera {
  const portrait = isPortrait(view.width, view.height);
  const [heading, focal, line, frame] = portrait ? [60, 2.8, 0.53, 844 / 390] : [54, 1.68, 0.575, 900 / 1440];
  return {
    target: standing(portrait ? [528, 100, 4.2] : [522, 94, 3.4], heading, 30),
    distance: 30,
    pitch: 0,
    heading,
    focal,
    anchor: [0.5, 0.5 + ((line - 0.5) * frame * view.unit) / view.height],
    curve: 1,
  };
}

const flat = { pitch: 90, curve: 0 };

/** Straight down on `at`, at a given number of pixels per kilometer. */
function overhead(at: Vec3, scale: number, anchor: [number, number], view: Viewport) {
  return { target: at, distance: (opening(view).focal * view.unit) / scale, anchor };
}

/** The whole route, seen from above and centered in `frame`. Both pages use it, so the map can carry over. */
function overview(view: Viewport, frame: Frame, zoom = 1) {
  const scale = Math.min((frame.width * 0.78) / 481, (frame.height * 0.66) / 109) * zoom;
  const anchor: [number, number] = [
    (frame.x + frame.width * 0.485) / view.width,
    (frame.y + frame.height * 0.5) / view.height,
  ];
  return overhead(mix(sites.pickup.at, sites.bagram.at, 0.5), scale, anchor, view);
}

/** Dark ground for text that starts `text` pixels up from the bottom of the screen. */
const footing = (text: number, height: number) => [1 - (text * 1.5) / height, 1 - (text * 0.68) / height] as const;

// Homepage

/** The project list pins at `pin`, the camera lands at `land`, and each project after the first gets `each`. */
export const list = { pin: 0.75, shown: 0.8, land: 0.95, first: 0.6, each: 0.5 };
const turn = (index: number) => list.pin + list.first + list.each * (index - 1);
export const projectAt = (s: number, count: number) =>
  Math.max(0, Math.min(count - 1, Math.floor((s - turn(1)) / list.each) + 1));
/** A scroll position where a given project is selected. */
export const showing = (index: number) => (index ? turn(index) + list.each * 0.4 : list.land + 0.07);
export const listLength = (count: number) => turn(count) - list.pin;

export function home(view: Viewport, frame: Frame, pinned: boolean) {
  const start = opening(view);
  const land = pinned ? list.land : 0.8;
  const camera = flightPath([
    { ...start, at: 0 },
    { at: land * 0.32, pitch: 8.5, distance: 37, heading: start.heading - 3 },
    { at: land * 0.64, target: [498, 118, 2.4], pitch: 43, distance: 175, heading: pinned ? 20 : 26, curve: 0.5 },
    { at: land, ...overview(view, frame), ...flat, heading: 0 },
    { at: land + 0.6, ...overview(view, frame, 1.045) },
  ]);
  const ramp = (from: number, to: number, start = 0.55, stop = 1) =>
    curve([[0, from], [land * start, from], [land * stop, to]]);
  const [top, bottom] = footing(view.height - frame.y - frame.height, view.height);
  const exposure = curve([[0, 1.1], [land * 0.6, 1.14], [land, 1.55]]);
  const foot = curve([[0, 0.5], [land * 0.5, 0.3], [land, pinned ? 0.96 : 0]]);
  const head = curve([[0, 0.3], [land * 0.35, 0.5], [land * 0.6, 0.75], [land, 0.6]]);
  const [footTop, footBottom, cool] = [ramp(0.66, top), ramp(1, bottom), ramp(0, 1)];
  const shown = curve([[land - 0.16, 0], [land + 0.02, 1]]);
  const now = curve([[land - 0.2, times.nextLaunch + 7], [land + 0.5, times.overview + 6]]);
  return (s: number): Shot => ({
    camera: camera(s),
    look: {
      exposure: exposure(s),
      foot: foot(s),
      head: head(s),
      footRange: [footTop(s), footBottom(s)],
      paper: 0,
      dusk: 0,
      cool: cool(s),
    },
    map: { now: now(s), shown: shown(s), wide: 1 },
  });
}

/** The same range after sunset. `rise` goes 0 to 1 as the last screen scrolls in. */
export function closing(view: Viewport, rise: number): Shot {
  const start = opening(view);
  const portrait = isPortrait(view.width, view.height);
  const heading = (portrait ? 60 : 56) + (1 - rise) * 3;
  const [x, y, z] = portrait ? [522, 94, 3.3] : [521, 93, 3.35];
  const eye: Vec3 = [x - (1 - rise) * 1.6, y + (1 - rise) * 1.2, z];
  return {
    camera: {
      ...start,
      target: standing(eye, heading, 30),
      heading,
      anchor: [0.5, (portrait ? 0.68 : start.anchor[1] + 0.09) + (1 - rise) * 0.56],
    },
    look: { exposure: 1.3, foot: 0.72, head: 0, footRange: [0.7, 1], paper: 0, dusk: 1, cool: 0 },
    map: { now: times.overview, shown: 0, wide: 1 },
  };
}

// Mission page

/** Where each sentence of the mission takes over. */
export const stepStarts = [0.8, 1.4, 2.05, 2.7, 3.3, 4.15, 4.75, 5.45] as const;
export const stepAt = (s: number) => stepStarts.findLastIndex((start) => s >= start - 0.02);
/** The clock and sentences are on screen between these two. */
export const missionShown = [0.68, 5.91] as const;
/** Paper starts, the relief reads as plaster, paper is blank. */
export const paperTurn = [5.95, 6.35, 7.1] as const;
/** How tall the mission section is. It starts half a screen down the page. */
export const missionHeight = 6.8;

export const clockAt = curve([
  [0.8, times.request],
  [1.25, times.request],
  [1.4, times.launch],
  [1.47, times.launch + 0.4],
  [2.03, times.onScene],
  [2.27, times.onScene],
  [2.35, times.departScene],
  [2.68, times.airfield],
  [3.27, times.airfield],
  [3.3, times.airfield + 0.6],
  [3.45, times.nextLaunch],
  [4.13, times.nextArrival],
  [4.37, times.nextArrival],
  [4.73, times.nextReturn],
  [4.85, times.nextReturn + 1],
  [5.43, times.hospital],
]);

/** Room kept clear at the bottom of the map for the sentence. */
export function textHeight({ width, height }: Viewport) {
  if (isPortrait(width, height)) return 262;
  return height < 620 ? height * 0.44 : Math.max(250, height * 0.36);
}

export function mission(view: Viewport, frame: Frame, toolbar: number) {
  const { width: w, height: h } = view;
  const portrait = isPortrait(w, h);
  const { pickup, maymana, bagram } = sites;
  const down = (at: Vec3, scale: number, x: number, y: number) => overhead(at, scale, [x, y], view);

  // Phones turn the map so the flight runs down the screen, in the direction of the scroll.
  const heading = portrait ? -80 : 0;
  const text = textHeight(view) + toolbar;
  const bar = Math.min(84, h * 0.14);
  const middle = (bar + (h - text)) / 2 / h;
  const tall = h - text - bar;
  const near = portrait ? (tall * 0.6) / 73.3 : (w * 0.5) / 73.3;
  const far = portrait ? (tall * 0.8) / 422 : Math.min((w * 0.76) / 481, (tall * 0.8) / 109);
  const shift = portrait ? 0 : 0.02;
  const west = portrait ? maymana.at : pickup.at;
  const last: [number, number] = [portrait ? 0.46 : 0.62, middle + (portrait ? 0.08 : 0.03)];

  const keys: Key[] = [
    { at: 0, ...opening(view), ...overview(view, frame), ...flat, heading: 0 },
    { at: 0.22, ...overview(view, frame, 1.03), heading: 0 },
    { at: 0.95, ...down(mix(pickup.at, maymana.at, 0.5), near, 0.5, middle), heading },
    { at: 1.35, ...down(mix(pickup.at, maymana.at, 0.5), near * 1.04, 0.5, middle) },
    { at: 2.15, ...down(mix(pickup.at, maymana.at, 0.36), near * 1.2, 0.5, middle) },
    { at: 2.75, ...down(mix(pickup.at, maymana.at, 0.66), near * 1.2, 0.5, middle) },
    { at: 3.09, ...down(mix(pickup.at, maymana.at, 0.7), near * 1.17, 0.5, middle) },
    { at: 3.65, ...down(mix(west, bagram.at, 0.5), far, 0.5 - shift, middle) },
    { at: 4.75, ...down(mix(west, bagram.at, 0.48), far * 1.05, 0.5 - shift, middle) },
    { at: 5.6, ...down(bagram.at, far * 1.75, ...last), ...flat, heading },
    { at: 7.1, ...down(bagram.at, far * 2.1, ...last) },
  ];
  const camera = flightPath(keys);

  const lead = footing(h - frame.y - frame.height, h);
  const steps = portrait
    ? [1 - (text * 1.8) / h, 1 - (text * 0.84) / h]
    : [1 - (text * 1.58) / h, 1 - (text * 0.6) / h];
  const exposure = curve([[0, 1.55], [0.95, 1.5], [3.09, 1.5], [3.65, 1.55], [5.65, 1.4]]);
  const foot = curve([[0, 0.96], [5.95, 0.95], [6.31, 0]]);
  const head = curve([[0, 0.6], [4.75, 0.55], [5.25, 0.75], [5.95, 0.75], [6.31, 0]]);
  const footTop = curve([[0, lead[0]], [0.25, lead[0]], [0.8, steps[0]]]);
  const footBottom = curve([[0, lead[1]], [0.25, lead[1]], [0.8, steps[1]]]);
  const cool = curve([[5.95, 1], [6.31, 0]]);
  const paper = curve([[paperTurn[0], 0], [paperTurn[1], 0.5], [paperTurn[2], 1]]);
  const shown = curve([[5.91, 1], [6.11, 0]]);
  const wide = curve([[0.28, 1], [0.54, 0], [3.13, 0], [3.45, 1]]);
  return (s: number): Shot => ({
    camera: camera(s),
    look: {
      exposure: exposure(s),
      foot: foot(s),
      head: head(s),
      footRange: [footTop(s), footBottom(s)],
      paper: paper(s),
      dusk: 0,
      cool: cool(s),
    },
    // The lead shows the whole route. The clock only starts once the camera has left it.
    map: { now: s < 0.54 ? times.overview : clockAt(s), shown: shown(s), wide: wide(s) },
  });
}

/** The mission page exactly as its loading picture shows it, however this window crops that picture. */
export function pictured(view: Viewport): Shot {
  // The size public/terrain/map-tall.avif and map.avif were taken at, and where the map window sat in them.
  const [w, h, top, tall] = isPortrait(view.width, view.height) ? [390, 844, 60, 505] : [1440, 900, 100, 438];
  const scale = Math.max(view.width / w, view.height / h);
  const down = (y: number) => (view.height - h * scale) / 2 + y * scale;
  const frame = { x: (view.width - w * scale) / 2, y: down(top), width: w * scale, height: tall * scale };
  const { camera, look, map } = mission(view, frame, 0)(0);
  const [from, to] = footing(h - top - tall, h);
  return { camera, map, look: { ...look, footRange: [down(from * h) / view.height, down(to * h) / view.height] } };
}

/** Eases from one view to another. Used when the page changes under the same map. */
export function blend(a: Shot, b: Shot, t: number): Shot {
  const mixed = (p: number, q: number) => p + (q - p) * t;
  const pair = (p: readonly [number, number], q: readonly [number, number]): [number, number] => [
    mixed(p[0], q[0]),
    mixed(p[1], q[1]),
  ];
  const [c, d] = [a.camera, b.camera];
  return {
    camera: {
      target: mix(c.target, d.target, t),
      distance: Math.exp(mixed(Math.log(c.distance), Math.log(d.distance))),
      pitch: mixed(c.pitch, d.pitch),
      heading: mixed(c.heading, d.heading),
      focal: mixed(c.focal, d.focal),
      anchor: pair(c.anchor, d.anchor),
      curve: mixed(c.curve, d.curve),
    },
    look: {
      exposure: mixed(a.look.exposure, b.look.exposure),
      foot: mixed(a.look.foot, b.look.foot),
      head: mixed(a.look.head, b.look.head),
      footRange: pair(a.look.footRange, b.look.footRange),
      paper: mixed(a.look.paper, b.look.paper),
      dusk: mixed(a.look.dusk, b.look.dusk),
      cool: mixed(a.look.cool, b.look.cool),
    },
    map: {
      now: mixed(a.map.now, b.map.now),
      shown: mixed(a.map.shown, b.map.shown),
      wide: mixed(a.map.wide, b.map.wide),
    },
  };
}
