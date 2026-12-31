// Every day at once on the map. Each dot is where the patient is on that day. At the limit, every one that isn't at Bagram turns orange.
import { clamp } from "../frame";
import { isLate, legsOf, limits, pickup, type Trip } from "./days";
import { COLORS } from "./piles";
import { asked, cut, north, pass, places, straight } from "./plans";
import type { Point } from "./plot";
import { toScreen, type Projection, type Spot } from "./terrain/camera";

/** The lines a crowd can take. */
export const crowdWays: Spot[][] = [north, pass, pickup, straight];
/** Where they can wait, and where all of them end up. A crowd grows away from the names, so those stay readable. */
const stays = ["maymana", "mazar", "bagram"] as const;
const leans = { maymana: [-0.6, -1], mazar: [0, 1], bagram: [1, -0.25] };
type Stay = (typeof stays)[number];
/** Which of those each line goes from and to. */
const ends: [Stay, Stay][] = [
  ["maymana", "mazar"],
  ["mazar", "bagram"],
  ["mazar", "bagram"],
  ["maymana", "bagram"],
];

/** The clock when the patient's time is up. */
export const limitAt = asked + limits.patient;
/** How long it takes after that until the last ones have turned orange. In minutes, and a quarter of a second. */
const TURN = 14;
/** Most of the days leave at the same time, and then they'd be one dot. So they fly in a flock, up to this many minutes ahead or behind. */
const SPREAD = 17;
/** How many have to leave within ten minutes to fly in one. */
const FLOCK = 90;
/** The first of a flock takes off this many minutes before the plan says. At Maymana that's when the patient can leave. */
const EARLY = 10;
/** How long it takes to get in line after they leave, and out of it before they land. In minutes. */
const JOIN = 24;
const STEPS = 200;
/** The angle between seeds in a sunflower. Each next one lands where there's the most room. */
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** Where the Salang Pass is on the way there, as a part of it. They have to squeeze through. */
const PASS = 0.837;

const smooth = (x: number) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
/** They pick up speed when they leave and slow down before they land. */
const glide = (t: number) => {
  const a = 0.14;
  if (t < a) return (t * t) / (2 * a * (1 - a));
  if (t > 1 - a) return 1 - ((1 - t) * (1 - t)) / (2 * a * (1 - a));
  return (t - a / 2) / (1 - a);
};

/** How far apart the dots of a crowd are, in pixels. A sharp screen can have them closer. */
const apart = (scale: number) => clamp(1.75 * scale, (globalThis.devicePixelRatio ?? 1) >= 2 ? 1.5 : 2, 4.8);
/** How thick the trail gets where every day went that way, as a part of that. Fewer days make it thinner. */
const THICK = 4.4;
const PALE = "rgb(206 208 205)";
/** How wide a crowd of this many is, from its middle. */
const radius = (count: number, scale: number) => apart(scale) * Math.sqrt(count / Math.PI);
/** How far a trail reaches to each side if every day went that way, in pixels. */
export const trailSide = (scale: number) => (THICK * apart(scale)) / 2;
/** How far a crowd reaches on the side of the name. */
const inner = (scale: number) => 3.6 * apart(scale);
/** How far the middle of a crowd is from its place. */
const lean = (stay: Stay, count: number, scale: number) => leans[stay].map((way) => way * Math.max(0, radius(count, scale) - inner(scale)));
/** How large a crowd of this many is: its radius, and where its middle is from each place. In pixels. */
export const crowdSize = (count: number, scale: number) => ({
  across: radius(count, scale) + 2,
  spots: stays.map((stay) => lean(stay, count, scale)),
});

type Flight = { way: number; leaves: number; lands: number };
type Dot = {
  legs: Flight[];
  /** Its place in the flock, sideways. */
  side: number;
  turn: number;
  late: boolean;
};
type Flock = {
  dots: Dot[];
  /** Who's closest to the middle at each place: whoever leaves next, or at the hospital whoever got there first. */
  order: Record<Stay, number[]>;
  /** Its direction from the middle of each crowd. */
  spin: Record<Stay, Float32Array>;
};

const known = new WeakMap<Trip[], Flock>();
function flock(trips: Trip[]): Flock {
  const before = known.get(trips);
  if (before) return before;
  const flights = trips.map((trip) => legsOf(trip).map(({ way, ...times }): Flight => ({ way: crowdWays.indexOf(way), ...times })));
  const together = new Map<string, number>();
  const group = ({ way, leaves }: Flight) => `${way} ${Math.round(leaves / 10)}`;
  for (const flight of flights.flat()) together.set(group(flight), (together.get(group(flight)) ?? 0) + 1);
  const dots = trips.map((trip, day): Dot => {
    // Everyone's place in a sunflower that gets stretched along the way. The days are shuffled first.
    const seed = (day * 787) % trips.length;
    const [far, turn] = [((seed + 0.5) / trips.length) ** 0.56, seed * GOLDEN];
    const ahead = far * Math.cos(turn) * SPREAD;
    return {
      legs: flights[day].map((flight) => {
        if (together.get(group(flight))! <= FLOCK) return flight;
        // The last of a flock lands right on time. So at the limit, everyone who makes it is there, and nobody else is.
        const lands = flight.lands + (ahead - SPREAD) / 2;
        return { ...flight, leaves: flight.leaves + ahead + SPREAD - EARLY, lands: flight.lands > limitAt ? Math.max(lands, limitAt + 1) : lands };
      }),
      side: far * Math.sin(turn),
      turn: (seed * 2.399) % (2 * Math.PI),
      late: isLate(trip),
    };
  });
  const all = dots.map((_, day) => day);
  const sorted = (days: number[], when: (dot: Dot) => number) => [...days].sort((a, b) => when(dots[a]) - when(dots[b]) || a - b);
  const order = {
    maymana: sorted(all, ({ legs }) => legs[0].leaves),
    mazar: sorted(
      all.filter((day) => dots[day].legs.length > 1),
      ({ legs }) => legs[1].leaves,
    ),
    bagram: sorted(all, ({ legs }) => legs.at(-1)!.lands),
  };
  const spin = Object.fromEntries(
    stays.map((stay) => {
      const turns = new Float32Array(dots.length);
      order[stay].forEach((day, i) => (turns[day] = i * GOLDEN));
      return [stay, turns];
    }),
  ) as Flock["spin"];
  const made = { dots, order, spin };
  known.set(trips, made);
  return made;
}
/** When each day's dot gets to the hospital on the map. */
export const landings = (trips: Trip[]) => flock(trips).dots.map(({ legs }) => legs.at(-1)!.lands);
/** Which of the lines they take. */
export const usedBy = (trips: Trip[]) => {
  const { dots } = flock(trips);
  return crowdWays.flatMap((_, i) => (dots.some(({ legs }) => legs.some(({ way }) => way === i)) ? [i] : []));
};
/** When the first one leaves. */
export const firstOut = (trips: Trip[]) => Math.min(...flock(trips).dots.map(({ legs }) => legs[0].leaves));

export function createCrowd(canvas: HTMLCanvasElement) {
  const paint = canvas.getContext("2d")!;
  const sprites = COLORS.map(() => document.createElement("canvas"));
  /** Points along each way, and which way is to the right there. The map is never turned, so that doesn't change. */
  const tracks = crowdWays.map((way) =>
    Array.from({ length: STEPS + 1 }, (_, i) => {
      const [at, a, b] = [0, -0.04, 0.04].map((d) => cut(way, i / STEPS + d).at(-1)!);
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return { at, right: [(b[1] - a[1]) / long, (b[0] - a[0]) / long] };
    }),
  );
  let shape = "";
  let pixels = 1;
  let gap = 2;
  const area = { left: 0, top: 0, width: 0, height: 0 };
  /** Each way on screen: x, y, and which way is sideways. */
  const paths = tracks.map(() => new Float32Array((STEPS + 1) * 4));
  /** How many have been past each point of each way, and how many of those were late. */
  const past = crowdWays.map(() => new Float32Array(STEPS + 1));
  const late = crowdWays.map(() => new Float32Array(STEPS + 1));
  let spot = {} as Record<Stay, Point>;
  let rank = {} as Record<Stay, Float32Array>;

  function layout(view: Projection, size: number) {
    const key = [view.scale, ...view.center, ...view.target, size, window.devicePixelRatio].join();
    if (key === shape) return;
    shape = key;
    gap = apart(view.scale);
    spot = Object.fromEntries(stays.map((stay) => [stay, toScreen(view, places[stay].at)])) as typeof spot;
    tracks.forEach((track, way) =>
      track.forEach(({ at, right }, i) => {
        const { x, y } = toScreen(view, at);
        paths[way].set([x, y, right[0], right[1]], i * 4);
      }),
    );
    const { across, spots } = crowdSize(size, view.scale);
    const boxes = stays.map((stay, i) => ({ x: spot[stay].x + spots[i][0], y: spot[stay].y + spots[i][1] }));
    // The flock is a little wider than its way.
    const left = Math.floor(boxes[0].x - across);
    const top = Math.floor(Math.min(boxes[0].y - across, spot.mazar.y - 12 * gap));
    const width = Math.ceil(boxes[2].x + across) - left;
    const height = Math.ceil(Math.max(boxes[1].y + across, boxes[2].y + across, spot.bagram.y + 8 * gap)) - top;
    const density = Math.min(3, window.devicePixelRatio || 1);
    // A new size is slow, and while the map glides there'd be one for every frame. So it only ever gets larger, with some to spare.
    if (width > area.width || height > area.height || density !== pixels) {
      pixels = density;
      const [wide, high] = [Math.max(area.width, width + 40), Math.max(area.height, height + 40)];
      canvas.width = Math.round(wide * pixels);
      canvas.height = Math.round(high * pixels);
      canvas.style.width = `${wide}px`;
      canvas.style.height = `${high}px`;
      Object.assign(area, { width: wide, height: high });
    }
    Object.assign(area, { left, top });
    canvas.style.transform = `translate(${left}px, ${top}px)`;
    // The patient's square, smaller.
    const dot = Math.max(2, Math.round(gap * 0.62 * pixels));
    const edge = Math.max(1, Math.round(gap * 0.2 * pixels));
    if (sprites[0].width === dot + 2 * edge) return;
    sprites.forEach((sprite, i) => {
      sprite.width = sprite.height = dot + 2 * edge;
      const brush = sprite.getContext("2d")!;
      brush.fillStyle = "rgb(7 9 13 / 0.62)";
      brush.fillRect(0, 0, sprite.width, sprite.height);
      brush.fillStyle = `rgb(${COLORS[i]})`;
      brush.fillRect(edge, edge, dot, dot);
    });
  }

  /**
   * Draws the trails. Each is as thick as the number of days that have gone that way, and after the limit the late ones are the orange
   * part of it, on the right. Returns how far along its way each one is.
   */
  const trails = (days: number, over: number) =>
    paths.map((at, way) => {
      const [all, slow] = [past[way], late[way]];
      for (let k = STEPS - 1; k >= 0; k--) {
        all[k] += all[k + 1];
        slow[k] += slow[k + 1];
      }
      let end = STEPS;
      while (end > 0 && !all[end]) end--;
      if (!end) return 0;
      /** A band between two edges. Each is from -1 on the left to 1 on the right. */
      const band = (color: string, left: (k: number) => number, right: (k: number) => number) => {
        const shape = new Path2D();
        const edge = (k: number, side: number) => {
          const half = side * Math.max(0.5, (THICK * gap * all[k]) / days / 2);
          const [x, y] = [at[k * 4] + at[k * 4 + 2] * half, at[k * 4 + 1] + at[k * 4 + 3] * half];
          shape.lineTo((x - area.left) * pixels, (y - area.top) * pixels);
        };
        for (let k = 0; k <= end; k++) edge(k, left(k));
        for (let k = end; k >= 0; k--) edge(k, right(k));
        paint.fillStyle = color;
        paint.fill(shape);
      };
      const split = (k: number) => 1 - (2 * over * slow[k]) / all[k];
      band("rgb(7 9 13 / 0.5)", (k) => -1 - 2 / Math.max(1, (THICK * gap * all[k]) / days), (k) => 1 + 2 / Math.max(1, (THICK * gap * all[k]) / days));
      band(PALE, () => -1, split);
      if (over && slow[0]) band(`rgb(${COLORS[6]})`, split, () => 1);
      return end / STEPS;
    });

  return {
    /** Draws one moment, and returns how far along each way someone has been. */
    draw(view: Projection, { trips, now }: { trips: Trip[]; now: number }) {
      layout(view, trips.length);
      const { dots, order, spin } = flock(trips);
      if (rank.maymana?.length !== dots.length) rank = Object.fromEntries(stays.map((stay) => [stay, new Float32Array(dots.length)])) as typeof rank;
      const here = {
        maymana: ({ legs }: Dot) => now < legs[0].leaves,
        mazar: ({ legs }: Dot) => now >= legs[0].lands && now < legs[1].leaves,
        bagram: ({ legs }: Dot) => now >= legs.at(-1)!.lands,
      };
      const middle = {} as Record<Stay, Point>;
      for (const stay of stays) {
        let count = 0;
        for (const day of order[stay]) {
          rank[stay][day] = count;
          if (here[stay](dots[day])) count++;
        }
        const [x, y] = lean(stay, count, view.scale);
        middle[stay] = { x: spot[stay].x + x, y: spot[stay].y + y };
      }
      const wait = (stay: Stay, day: number): Point => {
        const far = (gap * Math.sqrt(rank[stay][day] + 0.5)) / Math.sqrt(Math.PI);
        const turn = spin[stay][day];
        return { x: middle[stay].x + Math.cos(turn) * far, y: middle[stay].y + Math.sin(turn) * far };
      };

      const flight = ({ legs }: Dot) => legs[legs.length > 1 && now >= legs[1].leaves ? 1 : 0];
      for (const count of [...past, ...late]) count.fill(0);
      for (const dot of dots) {
        const { way, leaves, lands } = flight(dot);
        const add = (way: number, k: number) => {
          past[way][k]++;
          if (dot.late) late[way][k]++;
        };
        if (way === 1 || way === 2) add(0, STEPS);
        if (now >= leaves) add(way, Math.floor(glide(clamp((now - leaves) / (lands - leaves))) * STEPS));
      }
      paint.clearRect(0, 0, canvas.width, canvas.height);
      const been = trails(dots.length, smooth((now - limitAt) / TURN));

      const half = sprites[0].width / 2;
      const put = (dot: Dot, day: number, { x, y }: Point) => {
        // It spreads through a crowd from the middle out.
        const turned = dot.late ? smooth((now - limitAt - 0.6 * TURN * Math.sqrt(rank[ends[flight(dot).way][0]][day] / dots.length)) / (0.4 * TURN)) : 0;
        paint.drawImage(sprites[Math.round(turned * 6)], (x - area.left) * pixels - half, (y - area.top) * pixels - half);
      };
      dots.forEach((dot, day) => {
        const { way, leaves, lands } = flight(dot);
        const [from, to] = ends[way];
        if (now < leaves) return put(dot, day, wait(from, day));
        if (now >= lands) return put(dot, day, wait(to, day));
        const part = glide((now - leaves) / (lands - leaves));
        const at = paths[way];
        const k = Math.min(STEPS - 1, Math.floor(part * STEPS));
        const t = part * STEPS - k;
        const get = (n: number) => at[k * 4 + n] + (at[k * 4 + 4 + n] - at[k * 4 + n]) * t;
        const squeeze = way === 1 ? 1 - 0.62 * Math.exp(-(((part - PASS) / 0.1) ** 2)) : 1;
        // On the plane's line they're further apart already.
        const wide = (way > 1 ? 3.6 : 7.8) * gap * squeeze * smooth(part / 0.24) * smooth((1 - part) / 0.2);
        const side = (dot.side + 0.13 * Math.sin(now / 9 + dot.turn)) * wide;
        const [out, home] = [1 - smooth((now - leaves) / JOIN), 1 - smooth((lands - now) / JOIN)];
        const [a, b] = [wait(from, day), wait(to, day)];
        put(dot, day, {
          x: get(0) + get(2) * side + (a.x - spot[from].x) * out + (b.x - spot[to].x) * home,
          y: get(1) + get(3) * side + (a.y - spot[from].y) * out + (b.y - spot[to].y) * home,
        });
      });
      return been;
    },
  };
}
