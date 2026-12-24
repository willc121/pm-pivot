// Where the camera is and what the map shows at every scroll position, for both pages.
// Positions are in screen heights from the top of the page.
import { mix, sites, times } from "./mission";
import { place } from "./places/place";
import type { Camera, Vec3, Viewport } from "./terrain/camera";
import type { Look } from "./terrain/engine";
import { curve, flightPath, type Key } from "./terrain/path";

type View = { camera: Camera; look: Look };
/** The mission map, with what its labels show. */
export type Shot = View & {
  map: {
    /** Mission clock, in minutes. */
    now: number;
    /** 0 hides the labels, 1 shows them. */
    shown: number;
    /** 0 is the pickup leg with the two Black Hawks, 1 is the whole route with the C-130. */
    wide: number;
  };
};
/** What is on screen: the opening's place, the map, or one dissolving into the other. */
export type Scene = {
  place?: View;
  chart?: Shot;
  /** 0 shows only the place, 1 shows only the map. */
  mix: number;
};
/** The part of the screen the route has to fit in. */
export type Frame = { x: number; y: number; width: number; height: number };

/** Opening words hold still while the camera moves, then they are gone. The idle drift stops with them. */
export const headlineOut = [0.05, 0.34] as const;

export const isPortrait = (width: number, height: number) => width / height < 0.8;

/** Sizes the reference frame like `object-fit: cover`, so the still and the live view line up. */
export function viewport(width: number, height: number): Viewport {
  const [w, h] = isPortrait(width, height) ? [390, 844] : [1440, 900];
  return { width, height, unit: Math.max(width / w, height / h) * w };
}

/** Where an anchor chosen on the reference frame lands once this window has cropped that frame. */
function cropped([x, y]: [number, number], { width, height, unit }: Viewport): [number, number] {
  const [fx, fy] = place.focus;
  const tall = isPortrait(width, height) ? 844 / 390 : 900 / 1440;
  return [fx + ((x - fx) * unit) / width, fy + ((y - fy) * tall * unit) / height];
}

function framed(at: "opening" | "closing", view: Viewport): Camera {
  const framing = place[at][isPortrait(view.width, view.height) ? "tall" : "wide"];
  return { ...framing, anchor: cropped(framing.anchor, view), pitch: 0, curve: 1 };
}

const flat = { pitch: 90, curve: 0 };

/** Straight down on `at`, at a given number of pixels per kilometer. */
function overhead(at: Vec3, scale: number, anchor: [number, number], view: Viewport) {
  const focal = isPortrait(view.width, view.height) ? 2.8 : 1.68;
  return { target: at, distance: (focal * view.unit) / scale, focal, anchor };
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

/**
 * How the opening's place gives way to the map, in fractions of the way down. Night falls on one, they trade places in
 * the dark, and day comes up on the other, so they never look like the same mountains. Both shrink and spin at the same
 * rate throughout, which makes it one camera move.
 */
const HANDOVER = { sunset: 0.3, from: 0.6, to: 0.7, day: 0.88, spin: 15 };

export function home(view: Viewport, frame: Frame, pinned: boolean) {
  const start = framed("opening", view);
  const land = pinned ? list.land : 0.8;
  const [sunset, from, to, day] = [HANDOVER.sunset, HANDOVER.from, HANDOVER.to, HANDOVER.day].map((at) => at * land);
  // Close enough that the map fills the screen when it appears, whatever the shape of its window.
  const zoom = pinned ? 1.7 : 3.2;
  // How far the shared move has to go at a given point: 1 at the start of the dissolve, 0 once the map has landed.
  const left = curve([[0, 1], [from, 1], [land, 0]]);
  const rise = flightPath([
    { ...start, at: 0 },
    { at: from * 0.42, pitch: 11, distance: start.distance * 1.3, heading: start.heading - 5 },
    { at: from, pitch: 76, distance: start.distance * 2.5, heading: start.heading - 24, curve: 0.3 },
    { at: to, pitch: 90, curve: 0 },
  ]);
  const map = flightPath([
    { at: 0, ...overview(view, frame), ...flat, heading: 0 },
    { at: land, ...overview(view, frame) },
    { at: land + 0.6, ...overview(view, frame, 1.045) },
  ]);

  const { look } = place.opening;
  const [top, bottom] = footing(view.height - frame.y - frame.height, view.height);
  // Eyes adjust to the dark: night is lifted enough to stay a picture.
  const exposure = curve([[0, look.exposure], [sunset, look.exposure], [from, look.exposure * 2.3], [to, look.exposure * 1.6]]);
  const foot = curve([[0, look.foot], [from * 0.7, 0]]);
  const head = curve([[0, look.head], [from * 0.6, 0.55]]);
  const dusk = curve([[0, 0], [sunset, 0], [from * 0.85, 1], [from, 2]]);
  const chartDusk = curve([[from, 2], [to, 1.6], [day, 0]]);
  const chartCool = curve([[to, 0], [day, 1]]);
  const chartExposure = curve([[from, 3.6], [to, 3], [day, 1.55]]);
  const chartFoot = curve([[from, 0], [pinned ? list.shown : day, pinned ? 0.96 : 0]]);
  const chartHead = curve([[from, 0.55], [land, 0.6]]);
  const shown = curve([[land - 0.1, 0], [land + 0.04, 1]]);
  const now = curve([[land - 0.2, times.nextLaunch + 7], [land + 0.5, times.overview + 6]]);
  const dissolve = curve([[from, 0], [to, 1]]);
  const centered = curve([[0, 0], [from, 1]]);

  /** `windowTop` is where the map's window starts right now. It only moves when the list scrolls with the page. */
  return (s: number, windowTop: number): Scene => {
    const [over, under] = [map(s), rise(s)];
    // On phones the window is still on its way up the screen, so the map waits in the middle and meets it there.
    const y = between((windowTop + frame.height / 2) / view.height, 0.5, pinned ? 0 : left(s));
    // The part of the zoom and turn still to come. Going past the start of the dissolve, the place keeps moving with it.
    const rest = left(s);
    const gone = 1 - rest;
    return {
      mix: dissolve(s),
      place: {
        camera: {
          ...under,
          distance: under.distance * zoom ** gone,
          heading: under.heading - HANDOVER.spin * gone,
          anchor: pair(start.anchor, [(frame.x + frame.width / 2) / view.width, y], centered(s)),
        },
        look: {
          exposure: exposure(s),
          foot: foot(s),
          head: head(s),
          footRange: look.footRange,
          paper: 0,
          dusk: dusk(s),
          cool: 0,
        },
      },
      chart: {
        camera: {
          ...over,
          distance: over.distance / zoom ** rest,
          heading: HANDOVER.spin * rest,
          anchor: [over.anchor[0], y],
        },
        look: {
          exposure: chartExposure(s),
          foot: chartFoot(s),
          head: chartHead(s),
          footRange: [top, bottom],
          paper: 0,
          dusk: chartDusk(s),
          cool: chartCool(s),
        },
        map: { now: now(s), shown: shown(s), wide: 1 },
      },
    };
  };
}

/** The same place after sunset. `rise` goes 0 to 1 as the last screen scrolls in. */
export function closing(view: Viewport, rise: number): Scene {
  const camera = framed("closing", view);
  const { look } = place.closing;
  return {
    mix: 0,
    place: {
      camera: {
        ...camera,
        heading: camera.heading + (1 - rise) * 3,
        anchor: [camera.anchor[0], camera.anchor[1] + (1 - rise) * 0.56],
      },
      look: { ...look, head: 0, paper: 0, dusk: 1, cool: 0 },
    },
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

export function mission(view: Viewport, frame: Frame, toolbar: number): (s: number) => Scene & { chart: Shot } {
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
    { at: 0, ...overview(view, frame), ...flat, heading: 0 },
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
  return (s) => ({
    mix: 1,
    chart: {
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
    },
  });
}

/** The mission page exactly as its loading picture shows it, however this window crops that picture. */
export function pictured(view: Viewport): Scene {
  // The size public/terrain/map-tall.avif and map.avif were taken at, and where the map window sat in them.
  const [w, h, top, tall] = isPortrait(view.width, view.height) ? [390, 844, 60, 505] : [1440, 900, 100, 438];
  const scale = Math.max(view.width / w, view.height / h);
  const down = (y: number) => (view.height - h * scale) / 2 + y * scale;
  const frame = { x: (view.width - w * scale) / 2, y: down(top), width: w * scale, height: tall * scale };
  const { chart, mix } = mission(view, frame, 0)(0);
  const [from, to] = footing(h - top - tall, h);
  const footRange = [down(from * h) / view.height, down(to * h) / view.height] as const;
  return { mix, chart: { ...chart, look: { ...chart.look, footRange } } };
}

const between = (a: number, b: number, t: number) => a + (b - a) * t;
const pair = (a: readonly [number, number], b: readonly [number, number], t: number): [number, number] => [
  between(a[0], b[0], t),
  between(a[1], b[1], t),
];

function blendView<V extends View>(a: V, b: V, t: number): View {
  const [c, d] = [a.camera, b.camera];
  return {
    camera: {
      target: mix(c.target, d.target, t),
      distance: Math.exp(between(Math.log(c.distance), Math.log(d.distance), t)),
      pitch: between(c.pitch, d.pitch, t),
      heading: between(c.heading, d.heading, t),
      focal: between(c.focal, d.focal, t),
      anchor: pair(c.anchor, d.anchor, t),
      curve: between(c.curve, d.curve, t),
    },
    look: {
      exposure: between(a.look.exposure, b.look.exposure, t),
      foot: between(a.look.foot, b.look.foot, t),
      head: between(a.look.head, b.look.head, t),
      footRange: pair(a.look.footRange, b.look.footRange, t),
      paper: between(a.look.paper, b.look.paper, t),
      dusk: between(a.look.dusk, b.look.dusk, t),
      cool: between(a.look.cool, b.look.cool, t),
    },
  };
}

/** Eases from one scene to another when the page changes. The same ground glides. Different grounds dissolve. */
export function blend(a: Scene, b: Scene, t: number): Scene {
  const chart = a.chart && b.chart && {
    ...blendView(a.chart, b.chart, t),
    map: {
      now: between(a.chart.map.now, b.chart.map.now, t),
      shown: between(a.chart.map.shown, b.chart.map.shown, t),
      wide: between(a.chart.map.wide, b.chart.map.wide, t),
    },
  };
  return {
    mix: between(a.mix, b.mix, t),
    place: a.place && b.place ? blendView(a.place, b.place, t) : (b.place ?? a.place),
    chart: chart ?? b.chart ?? a.chart,
  };
}
