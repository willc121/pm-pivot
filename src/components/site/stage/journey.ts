// What is on screen at every scroll position, for both pages.
// Positions are in screen heights from the top of the page.
import type { Frame as Tick } from "../frame";
import { createPlayer, createTimeline } from "../scroll/timeline";
import { crowdSize } from "./crowd";
import { mix, sites, times } from "./mission";
import { places } from "./plans";
import type { Camera, Spot, Viewport } from "./terrain/camera";
import type { Look } from "./terrain/engine";
import { curve, flightPath, type Key } from "./terrain/path";

/** The mission map, with what its labels show. */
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
/** The photo, seen from the side the whole time. Only its light changes, and it moves slightly closer. */
export type Picture = {
  /** 0 is sunset, 1 is dusk, 2 is night, 3 is gone. */
  hour: number;
  /** How much it is enlarged, on top of filling the screen. */
  push: number;
  /** How far down it sits, in percent of the screen. */
  drop: number;
};
export type Scene = {
  photo?: Picture;
  chart?: Shot;
  /** 0 shows only the photo, 1 shows only the map. */
  mix: number;
};
/** The part of the screen the route has to fit in. */
export type Frame = { x: number; y: number; width: number; height: number };

/** Opening words hold still at first, then they are gone. The idle drift stops with them. */
export const headlineOut = [0.05, 0.34] as const;

export const isPortrait = (width: number, height: number) => width / height < 0.8;

/** Sizes the reference frame like `object-fit: cover`, so the map's loading picture and the live view line up. */
export function viewport(width: number, height: number): Viewport {
  const [w, h] = isPortrait(width, height) ? [390, 844] : [1440, 900];
  return { width, height, unit: Math.max(width / w, height / h) * w };
}

/** Straight down on `at`, at a given number of pixels per kilometer. */
function overhead(at: Spot, scale: number, anchor: [number, number], view: Viewport) {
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

/** For a map that fills the screen. Its own edges stay out of sight. */
const everywhere = [-1, 2] as const;

/** Dark ground for text that starts `text` pixels up from the bottom of the screen. */
const footing = (text: number, height: number) => [1 - (text * 1.5) / height, 1 - (text * 0.68) / height] as const;

// Homepage

/** The project list pins at `pin`, and the map settles at `land`. */
export const list = { pin: 0.75, shown: 0.8, land: 0.95 };
/**
 * The first project gets `first`, and each one after it gets `each`. A finger drags the page along with it, so on touch screens
 * the projects are a whole screen apart. Otherwise one long swipe could pass two of them.
 */
const paces = { wheel: { first: 0.6, each: 0.5 }, touch: { first: 0.87, each: 1 } };
const paceOf = (touch: boolean) => (touch ? paces.touch : paces.wheel);
const turn = (index: number, touch: boolean) => list.pin + paceOf(touch).first + paceOf(touch).each * (index - 1);
export const projectAt = (s: number, count: number, touch = false) =>
  Math.max(0, Math.min(count - 1, Math.floor((s - turn(1, touch)) / paceOf(touch).each) + 1));
/** Where a given project is up. The page stops there. */
export const showing = (index: number, touch = false) =>
  index ? turn(index, touch) + paceOf(touch).each * 0.4 : list.land + 0.07;
export const listLength = (count: number, touch = false) => turn(count, touch) - list.pin;

/**
 * The sun sets on the photo until it is night. The map comes up out of the dark, and then its day begins. If it's `framed`,
 * it ends where its window does, so it stays off the title and the name.
 */
export function home(view: Viewport, frame: Frame, pinned: boolean, framed: boolean) {
  const land = pinned ? list.land : 1;
  const at = (...points: [number, number][]) => curve(points.map(([s, value]) => [s * land, value]));
  const camera = flightPath([
    { at: 0, ...overview(view, frame, 0.94), heading: 0 },
    { at: land * 0.5, ...overview(view, frame, 0.94) },
    { at: land, ...overview(view, frame) },
    { at: land + 0.6, ...overview(view, frame, 1.045) },
  ]);
  const footRange = footing(view.height - frame.y - frame.height, view.height);
  // On phones the title scrolls up over the night sky, so that stays until the title has passed.
  const hour = at([0, 0], [0.05, 0], [0.36, 1], [0.57, 2], [pinned ? 0.8 : 0.94, 2], [pinned ? 1 : 1.18, 3]);
  const push = at([0, 0], [1, 0.09]);
  const mixed = at([0, 0], [0.53, 0], [0.7, 1]);
  const night = at([0, 1], [0.65, 1], [0.93, 0]);
  const exposure = at([0, 2.6], [0.65, 2.6], [0.93, 1.55]);
  const foot = at([0, 0], [0.54, 0], [pinned ? 0.84 : 1, pinned ? 0.96 : 0]);
  const shown = curve([[land - 0.1, 0], [land + 0.04, 1]]);
  const now = curve([[land - 0.2, times.nextLaunch + 7], [land + 0.5, times.overview + 6]]);

  /** `top` is where the map's window starts right now. It only moves when the list scrolls with the page. */
  return (s: number, top: number): Scene => {
    const shot = camera(s);
    return {
      mix: mixed(s),
      photo: { hour: hour(s), push: push(s), drop: 0 },
      chart: {
        camera: { ...shot, anchor: [shot.anchor[0], (top + frame.height / 2) / view.height] },
        look: {
          exposure: exposure(s),
          foot: foot(s),
          head: 0.6,
          footRange,
          window: framed ? [top / view.height, (top + frame.height) / view.height] : everywhere,
          paper: 0,
          night: night(s),
          cool: 1,
          clear: 1,
        },
        map: { now: now(s), shown: shown(s), wide: 1 },
      },
    };
  };
}

/** The same mountain after sunset. `rise` goes 0 to 1 as the last screen scrolls in. */
export const closing = (rise: number): Scene => ({
  mix: 0,
  photo: { hour: 1, push: 0.12 * (1 - rise), drop: 5 * (1 - rise) },
});

// Mission page

/**
 * The mission, one sentence at a time. Each takes over at `starts`. Everything has arrived by `from`, and nothing leaves
 * again before `to`. The page stops at `at`, just before the next thing happens, and getting there takes that many seconds.
 */
const stepTimes = [
  { starts: 0.8, from: 0.95, at: 1.2, to: 1.25, takes: 1.6 },
  { starts: 1.4, from: 1.42, at: 1.46, to: 1.48, takes: 1 },
  { starts: 2.05, from: 2.06, at: 2.24, to: 2.27, takes: 1.8 },
  { starts: 2.7, from: 2.75, at: 3.06, to: 3.09, takes: 1.8 },
  { starts: 3.3, from: 3.55, at: 3.62, to: 3.7, takes: 1.6 },
  { starts: 4.15, from: 4.16, at: 4.34, to: 4.37, takes: 1.8 },
  { starts: 4.75, from: 4.76, at: 4.82, to: 4.86, takes: 1.2 },
  { starts: 5.45, from: 5.55, at: 5.86, to: 5.9, takes: 2 },
];
export const stepAt = (s: number) => stepTimes.findLastIndex(({ starts }) => s >= starts - 0.02);
/** The clock and sentences are on screen between these two. */
export const missionShown = [0.68, 5.91] as const;
/** Paper starts, the relief reads as plaster, paper is blank. */
export const paperTurn = [5.95, 6.35, 7.1] as const;
/** Where the page goes on from the mission. */
const missionEnd = 7.3;
export const missionTimeline = createTimeline([{ at: 0, from: 0, to: 0.05, takes: 0 }, ...stepTimes], missionEnd);
const play = createPlayer(missionTimeline);
/** Where the mission is. On a touch screen it plays at its own pace. */
export const missionAt = (tick: Tick, touch: boolean) => (touch ? play(tick) : tick.scroll / tick.height);
/** How tall the mission section is. It starts half a screen down the page. */
export const missionHeight = { wheel: missionTimeline.end.wheel - 0.5, touch: missionTimeline.end.touch - 0.5 };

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
  const down = (at: Spot, scale: number, x: number, y: number) => overhead(at, scale, [x, y], view);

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
    { at: 0, ...overview(view, frame), heading: 0 },
    { at: 0.22, ...overview(view, frame, 1.03), heading: 0 },
    { at: 0.95, ...down(mix(pickup.at, maymana.at, 0.5), near, 0.5, middle), heading },
    { at: 1.35, ...down(mix(pickup.at, maymana.at, 0.5), near * 1.04, 0.5, middle) },
    { at: 2.15, ...down(mix(pickup.at, maymana.at, 0.36), near * 1.2, 0.5, middle) },
    { at: 2.75, ...down(mix(pickup.at, maymana.at, 0.66), near * 1.2, 0.5, middle) },
    { at: 3.09, ...down(mix(pickup.at, maymana.at, 0.7), near * 1.17, 0.5, middle) },
    { at: 3.65, ...down(mix(west, bagram.at, 0.5), far, 0.5 - shift, middle) },
    { at: 4.75, ...down(mix(west, bagram.at, 0.48), far * 1.05, 0.5 - shift, middle) },
    { at: 5.6, ...down(bagram.at, far * 1.75, ...last), heading },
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
        window: everywhere,
        paper: paper(s),
        night: 0,
        cool: cool(s),
        clear: 0,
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

/** Where the words of a stop are, in pixels. They start at `top` and end at `right`, and the choices fill what's under `floor`. */
export type Room = {
  top: number;
  right: number;
  floor: number;
  /** For every day at once: how many dots it needs room for, and where the words are. */
  crowd?: { count: number; words: Box[] };
};
export type Box = [left: number, top: number, right: number, bottom: number];

/** The way around the mountains, as big as it gets without touching the header or the words. It's null if there's no room for it. */
function around(view: Viewport, { top, floor, ...words }: Room) {
  const right = words.right + 24;
  const { width: w, height: h } = view;
  const { maymana, mazar, bagram } = places;
  const middle: Spot = [(maymana.at[0] + bagram.at[0]) / 2, (mazar.at[1] + bagram.at[1]) / 2];
  const edge = Math.max(20, w * 0.028);
  const bar = w > 640 ? Math.min(84, h * 0.14) : 60;
  const at = ([east, north]: Spot, scale: number, x: number, y: number) => [
    x + (east - middle[0]) * scale,
    y - (north - middle[1]) * scale,
  ];
  const phone = isPortrait(w, h) ? w <= 640 : h <= 500;
  // How far each place reaches with its name and its aircraft: to the left, to the right, and down.
  const names = [
    [maymana.at, 36, 58, phone ? 41 : 50],
    [mazar.at, phone ? 56 : 80, phone ? 166 : 80, 34],
    [bagram.at, 32, 32, phone ? 41 : 50],
  ] as const;
  const clear = (scale: number, x: number, y: number) => {
    const [[west, start], [east, stop]] = [at(maymana.at, scale, x, y), at(bagram.at, scale, x, y)];
    // The plane's straight line passes over the end of the heading.
    const past = (right - west) / (east - west);
    return (
      names.every(([place, left, across, down]) => {
        const [px, py] = at(place, scale, x, y);
        return px - left >= edge && px + across <= w - edge && py + down <= (px - left < right ? top : floor);
      }) && (past <= 0 || past >= 1 || start + (stop - start) * past + 26 <= top)
    );
  };
  for (let scale = 4.2; scale > 0.2; scale *= 0.985) {
    const y = bar + (!phone ? 24 : w > 640 ? 36 : 20) + (mazar.at[1] - middle[1]) * scale;
    const wide = (bagram.at[0] - middle[0]) * scale;
    // In the middle, or else as far to one side as it has to be. Only a phone needs the left one, for the long name at the fuel stop.
    for (const aside of phone ? [0, 0.25, 0.5, 0.75, 1, -0.25, -0.5, -0.75, -1] : [0, 0.25, 0.5, 0.75, 1]) {
      const x = w / 2 + (w / 2 - edge - (aside < 0 ? 36 : 32) - wide) * aside;
      if (!clear(scale, x, y)) continue;
      let down = 0;
      while (clear(scale, x, y + down + 4)) down += 4;
      return overhead(middle, scale, [x / w, (y + down * 0.45) / h], view);
    }
  }
  return null;
}

/** The ground is dark further west than this, in kilometers. */
const WEST = -108;
/** Below this many pixels for a kilometer, the crowds cover more of the route than they leave. */
const LEAST = 0.3;

/**
 * The same way with every day on it at once. Their crowds need room at both ends, so on a wide screen the map can have the side the
 * words leave. It's null if there's no room for it.
 */
function crowded(view: Viewport, { floor, crowd }: Room) {
  const { width: w, height: h } = view;
  const { maymana, mazar, bagram } = places;
  const { count, words } = crowd!;
  const middle: Spot = [(maymana.at[0] + bagram.at[0]) / 2, (mazar.at[1] + bagram.at[1]) / 2];
  const edge = Math.max(16, w * 0.02);
  const phone = isPortrait(w, h) ? w <= 640 : h <= 500;
  const roof = phone ? (w > 640 ? 84 : 80) : Math.min(84, h * 0.14) + 24;

  /** Everything that needs room at this size, from the middle of the route. It's null if a crowd would cover the name of another place. */
  const layout = (scale: number) => {
    const [m, z, b] = [maymana, mazar, bagram].map(({ at }) => [(at[0] - middle[0]) * scale, (middle[1] - at[1]) * scale]);
    const box = ([x, y]: number[], left: number, top: number, right: number, bottom: number): Box => [x + left, y + top, x + right, y + bottom];
    const names = [
      phone ? box(m, -36, 18, 36, 38) : box(m, -10, 18, 70, 46),
      phone ? box(z, 30, -36, 168, -4) : box(z, -80, -60, 80, -18),
      phone ? box(b, -56, 6, -8, 24) : box(b, -72, 10, -10, 36),
    ];
    const { across, spots } = crowdSize(count, scale);
    const discs = [m, z, b].map(([x, y], i) => [x + spots[i][0], y + spots[i][1]]);
    const covers = discs.some(([x, y], i) =>
      names.some((name, k) => k !== i && Math.hypot(Math.max(name[0] - x, 0, x - name[2]), Math.max(name[1] - y, 0, y - name[3])) < across + 3),
    );
    const marks = [m, z, b].map((at) => box(at, -10, -10, 10, 10));
    return covers ? null : { m, z, b, boxes: [...names, ...marks, ...discs.map((at) => box(at, -across, -across, across, across))] };
  };
  /** How high and how low the middle can be there. */
  const free = ({ m, z, b, boxes }: NonNullable<ReturnType<typeof layout>>, x: number) => {
    let [high, low] = [roof - z[1], Infinity];
    for (const [left, top, right, bottom] of boxes) {
      if (x + left < edge || x + right > w - edge) return null;
      [high, low] = [Math.max(high, -top), Math.min(low, floor - bottom)];
      for (const word of words) {
        if (x + left >= word[2] || x + right <= word[0]) continue;
        // The words above it are the header and the note. The rest go on to the bottom of the screen.
        if (word[3] < h) high = Math.max(high, word[3] - top);
        else low = Math.min(low, word[1] - bottom);
      }
    }
    // The plane's straight line passes over the end of the words.
    for (const [left, top, right, bottom] of words) {
      const end = Math.min(x + b[0], right) - x - m[0];
      if (bottom >= h && x + m[0] + end > Math.max(x + m[0], left)) low = Math.min(low, top - 18 - m[1] - ((b[1] - m[1]) * end) / (b[0] - m[0]));
    }
    return high <= low ? { x, y: high + (low - high) * 0.45 } : null;
  };
  /** The largest it can be with its middle no further right than `most`, in the middle of what's free there. */
  const best = (most: (scale: number) => number) => {
    for (let scale = 4.2; scale > LEAST; scale *= 0.985) {
      const parts = layout(scale);
      const spots = [];
      for (let x = 0; parts && x <= Math.min(w, most(scale)); x += 6) {
        const spot = free(parts, x);
        if (spot) spots.push(spot);
        else if (spots.length) break;
      }
      if (spots.length) return { scale, ...spots[spots.length >> 1] };
    }
    return null;
  };
  const any = best(() => w);
  if (!any) return null;
  // It's nicer with ground on both sides, if that doesn't make it much smaller.
  const full = best((scale) => (middle[0] - WEST) * scale);
  const { scale, x, y } = full && full.scale > any.scale * 0.84 ? full : any;
  return overhead(middle, scale, [x / w, y / h], view);
}
export const crowdFits = (view: Viewport, room: Room) => crowded(view, room) !== null;

/** The map after the white panel, where the plane breaks down. Its stops are `gap` screens apart, and `rooms` says what each one's words leave. */
export function decision(view: Viewport, rooms: readonly Room[], gap: number) {
  const fits = rooms.map((room) => (room.crowd ? crowded(view, room) : around(view, room)));
  const rest = overhead(mix(places.maymana.at, places.bagram.at, 0.5), 0.8, [0.5, 0.4], view);
  // Without room for it, the map is where it was, or where it's going to be.
  const stops = fits.map((fit, i) => fit ?? fits.slice(0, i).findLast(Boolean) ?? fits.find(Boolean) ?? rest);
  const closer = (camera: ReturnType<typeof overhead>, by: number) => ({ ...camera, distance: camera.distance / by, heading: 0 });
  const camera = flightPath([
    { at: -0.9, ...closer(stops[0], 0.95) },
    ...stops.map((stop, i) => ({ at: gap * i, ...closer(stop, 1) })),
    { at: gap * (stops.length - 1) + 1, ...closer(stops.at(-1)!, 1.03) },
  ]);
  // The words are over the map on a wide screen, and under it on a phone. Without room for the route, all of it goes dark.
  const upright = isPortrait(view.width, view.height);
  const ground = (by: number) => {
    return curve(rooms.map(({ top, floor }, i) => [gap * i, (fits[i] ? (upright ? top : floor) / view.height : -0.2) + by]));
  };
  const [from, to] = upright ? [ground(-0.05), ground(0.13)] : [ground(-0.12), ground(0.02)];
  const at = (s: number): Scene & { chart: Shot } => ({
    mix: 1,
    chart: {
      camera: camera(s),
      look: {
        exposure: 1.55,
        foot: 0.96,
        head: 0.6,
        footRange: [from(s), to(s)],
        window: everywhere,
        paper: 0,
        night: 0,
        cool: 1,
        clear: 0,
      },
      // It has names of its own.
      map: { now: times.nextLaunch, shown: 0, wide: 1 },
    },
  });
  return { at, empty: fits.map((fit) => !fit) };
}

const between = (a: number, b: number, t: number) => a + (b - a) * t;
const pair = (a: readonly [number, number], b: readonly [number, number], t: number): [number, number] => [
  between(a[0], b[0], t),
  between(a[1], b[1], t),
];

/** Eases from one scene to another when the page changes. The map glides. A photo and the map dissolve. */
export function blend(a: Scene, b: Scene, t: number): Scene {
  const scene = { mix: between(a.mix, b.mix, t), photo: b.photo ?? a.photo };
  if (!a.chart || !b.chart) return { ...scene, chart: b.chart ?? a.chart };
  const [c, d, from, to, before, after] = [a.chart.camera, b.chart.camera, a.chart.look, b.chart.look, a.chart.map, b.chart.map];
  return {
    ...scene,
    chart: {
      camera: {
        target: mix(c.target, d.target, t),
        distance: Math.exp(between(Math.log(c.distance), Math.log(d.distance), t)),
        heading: between(c.heading, d.heading, t),
        focal: between(c.focal, d.focal, t),
        anchor: pair(c.anchor, d.anchor, t),
      },
      look: {
        exposure: between(from.exposure, to.exposure, t),
        foot: between(from.foot, to.foot, t),
        head: between(from.head, to.head, t),
        footRange: pair(from.footRange, to.footRange, t),
        window: pair(from.window, to.window, t),
        paper: between(from.paper, to.paper, t),
        night: between(from.night, to.night, t),
        cool: between(from.cool, to.cool, t),
        clear: between(from.clear, to.clear, t),
      },
      map: {
        now: between(before.now, after.now, t),
        shown: between(before.shown, after.shown, t),
        wide: between(before.wide, after.wide, t),
      },
    },
  };
}
