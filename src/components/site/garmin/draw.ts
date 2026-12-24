import {
  dayOf,
  even,
  kinds,
  readActivities,
  readReadings,
  RUNS,
  spanOf,
  yearsOf,
  type Activity,
  type Fitness,
  type History,
  type Range,
  type Story,
} from "./chart";
import type { Step } from "./timeline";

export type Box = { x: number; y: number; width: number; height: number };
/** How the lines stand. */
export type Look = {
  /** The days that are showing. */
  range: Range;
  /** How tall the lines are. At 1 the longest of all reaches the top. */
  tall: number;
  /** How bright the runs before the race are, and everything else. */
  training: number;
  rest: number;
};
/** Something drawn over the lines: how visible it is, and how far along, 0 to 1. */
export type Layer = { shown: number; drawn: number };
export type View = Look & {
  /** Where the lines stand, in CSS pixels. */
  box: Box;
  /** Phones run time down the screen, so each year keeps enough room to read. */
  turned: boolean;
  /** How brightly each year is lit on top of that, first to last. */
  years: number[];
  stretches: Layer;
  race: Layer;
  fitness: Layer;
  load: Layer;
};
export type Fonts = { mono: string; sans: string };

const NIGHT = "#07090d";
const BONE = "#f4f4f1";
const SIGNAL = "#f4702f";

export const clamp = (x: number, low = 0, high = 1) => Math.max(low, Math.min(high, x));
export const between = (a: number, b: number, t: number) => a + (b - a) * t;
export const ramp = (x: number, a: number, b: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Readings further apart than this, in days, are joined by a dotted line. */
const GAP = 75;
/** Where a VO2 max reading sits on the chart, 0 to 1. */
const level = (value: number) => ((value - 40) / 25) * 0.92;

/** Moves from one stretch of time to another. One spot stays where it is, so it reads as a zoom and not a slide. */
function zoomTo(a: Range, b: Range, t: number): Range {
  const [wide, narrow] = [a[1] - a[0], b[1] - b[0]];
  if (Math.abs(wide - narrow) < 1) return [between(a[0], b[0], t), between(a[1], b[1], t)];
  const spot = (b[0] - a[0]) / (wide - narrow);
  const still = a[0] + spot * wide;
  const span = Math.exp(between(Math.log(wide), Math.log(narrow), t));
  return [still - spot * span, still + (1 - spot) * span];
}

export function createChart(history: History, fitness: Fitness, { stretches, race, load }: Story) {
  const activities = readActivities(history);
  const readings = readReadings(fitness);
  const all = spanOf(history);
  const days = all[1] - all[0];
  const run = activities[race.index];
  const isTraining = (a: Activity) => a.kind === RUNS && a.day < run.day;
  /** In the order they're drawn. The race and the runs before it are apart, because they stand out later. */
  const groups: { kind: number; as?: "training" | "race"; list: Activity[] }[] = [
    ...kinds.map((_, kind) => ({
      kind,
      list: activities.filter((a) => a.kind === kind && a !== run && !isTraining(a)),
    })),
    { kind: RUNS, as: "training", list: activities.filter(isTraining) },
    { kind: RUNS, as: "race", list: [run] },
  ];

  const tallest = ([from, to]: Range) =>
    Math.max(...activities.filter(({ day }) => day >= from && day < to).map(({ length }) => length));
  const everything: Look = { range: all, tall: 1, training: 1, rest: 1 };
  const dimmed: Look = { ...everything, training: 0.2, rest: 0.2 };
  const looks: Record<Step, Look> = {
    lead: everything,
    years: everything,
    boston: { range: race.range, tall: 0.94 / tallest(race.range), training: 1, rest: 0.26 },
    fitness: dimmed,
    // Low enough to leave room for the load above them.
    load: { range: load.range, tall: 0.5 / tallest(load.range), training: 0.26, rest: 0.26 },
    ask: everything,
  };

  /** Part of the way from one step's look to another's. */
  function lookAt(from: Step, to: Step, t: number): Look {
    const [a, b] = [looks[from], looks[to]];
    const closer = b.range[1] - b.range[0] < a.range[1] - a.range[0];
    return {
      range: zoomTo(a.range, b.range, t),
      // The longest days of all are in other years, so the lines only grow once those are out of the way.
      tall: between(a.tall, b.tall, closer ? ramp(t, 0.6, 1) : ramp(t, 0, 0.4)),
      training: between(a.training, b.training, t),
      rest: between(a.rest, b.rest, t),
    };
  }

  function draw(g: CanvasRenderingContext2D, view: View, fonts: Fonts) {
    const { box, turned, tall } = view;
    const [from, to] = view.range;
    const span = to - from;
    const along = turned ? box.height : box.width;
    const short = !turned && (box.height < 180 || box.width < 620);
    /** 0 with every year showing, 1 with only a few months. */
    const zoom = clamp(Math.log(days / span) / Math.log(days / 150));
    /** 0 to 1 along the time that is showing. */
    const when = (day: number) => (day - from) / span;
    // Up close, a line stands in the middle of its day.
    const noon = zoom / 2;
    const at = (time: number, height: number): [number, number] =>
      turned
        ? [box.x + height * box.width, box.y + time * box.height]
        : [box.x + time * box.width, box.y + (1 - height) * box.height];

    const title = short || (turned && box.height < 240) ? 15 : turned ? 17 : 22;
    const strong = `500 ${title}px ${fonts.sans}`;
    const small = `12px ${fonts.mono}`;
    /** Text with the lines behind it cleared away. */
    const write = (text: string, x: number, y: number, align: "left" | "right" | "center" = "left", color = BONE) => {
      const { width, fontBoundingBoxAscent: over } = g.measureText(text);
      const left = x - width * { left: 0, center: 0.5, right: 1 }[align];
      g.fillStyle = NIGHT;
      g.fillRect(left - 5, y - over * 0.86, width + 10, over * 1.2);
      g.textAlign = align;
      g.fillStyle = color;
      g.fillText(text, x, y);
    };
    const stroke = (points: [number, number][]) => {
      g.beginPath();
      points.forEach((point, i) => (i ? g.lineTo(...point) : g.moveTo(...point)));
      g.stroke();
    };

    const width = clamp((along / span) * 0.7, zoom > 0.9 && turned ? 1.3 : 1.1, 3.4);
    g.lineCap = "butt";
    g.lineWidth = width;
    const lines = (list: Activity[], alpha: number, since = from, until = to) => {
      if (alpha < 0.004) return;
      g.globalAlpha = alpha;
      g.beginPath();
      for (const { day, length } of list) {
        const time = when(day + noon);
        if (time < 0 || time > 1 || day < since || day >= until) continue;
        g.moveTo(...at(time, 0));
        g.lineTo(...at(time, length * tall));
      }
      g.stroke();
    };
    for (const { kind, as, list } of groups) {
      g.strokeStyle = kinds[kind].color;
      // The race gets a line of its own once it's the subject.
      lines(list, as === "training" ? view.training : view.rest * (as === "race" ? 1 - view.race.shown : 1));
    }
    view.years.forEach((alpha, i) => {
      if (alpha < 0.004) return;
      for (const { kind, list } of groups) {
        g.strokeStyle = kinds[kind].color;
        lines(list, alpha, dayOf(history.firstYear + i), dayOf(history.firstYear + i + 1));
      }
    });

    g.fillStyle = "#aeb4bb";
    g.font = small;
    g.textBaseline = "alphabetic";
    g.textAlign = "left";
    // The same spot these labels have in the homepage's drawing, where they are ordinary text in an 18px line.
    const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = g.measureText("0");
    const drop = (18 - up - down) / 2 + up;
    const label = (text: string, day: number, alpha: number) => {
      const time = when(day);
      const shown = alpha * clamp(1 + (time * along) / 24);
      if (shown < 0.004 || time > 0.985) return;
      g.globalAlpha = shown;
      const [x, y] = at(time, 0);
      g.fillText(text, turned ? box.x - 52 : x, turned ? y + drop : y + 8 + drop);
    };
    // On the smallest phones the years are too close together to name each one.
    const every = Math.ceil(((turned ? 15 : 40) * span) / (365 * along));
    yearsOf(history).forEach((year, i) => i % every || label(String(year), dayOf(year), 1 - ramp(zoom, 0.35, 0.7)));
    const close = ramp(zoom, 0.75, 1);
    if (close > 0.004) {
      const start = new Date(from * 864e5);
      const room = ((turned ? 18 : 40) * span) / along;
      for (let year = start.getUTCFullYear(), month = start.getUTCMonth(); dayOf(year, month) < to; month++) {
        // The month it starts in is named at the edge, if there's space before the next one.
        const day = Math.max(from, dayOf(year, month));
        if (dayOf(year, month + 1) - day > room) label(months[month % 12], day, close);
      }
    }

    if (view.load.shown > 0.004) {
      const { shown, drawn } = view.load;
      const top = Math.max(...load.weeks.map((week) => week.load)) * 1.07;
      const recent = load.weeks.length - 4;
      const gap = clamp((along / load.weeks.length) * 0.05, 1.5, 3);
      load.weeks.forEach((week, i) => {
        const rise = ramp(drawn, i * 0.03, 0.4 + i * 0.03);
        const [x1, y1] = at(when(week.end - 6), 0);
        const [x2, y2] = at(when(week.end + 1), (week.load / top) * rise);
        const [x, y, w, h] = turned
          ? [x1, y1 + gap, x2 - x1, y2 - y1 - gap * 2]
          : [x1 + gap, y2, x2 - x1 - gap * 2, y1 - y2];
        g.fillStyle = SIGNAL;
        g.globalAlpha = shown * (i < recent ? 0.07 : 0.17);
        g.fillRect(x, y, w, h);
        g.globalAlpha = shown * ramp(rise, 0, 0.1) * (i < recent ? 0.5 : 1);
        if (turned) g.fillRect(x + w - 2.5, y, 2.5, h);
        else g.fillRect(x, y, w, 2.5);
      });
      const usual = load.usual / top;
      const [first, last] = [load.weeks[recent], load.weeks.at(-1)!];
      const reach = ramp(drawn, 0.66, 0.9);
      g.globalAlpha = shown * ramp(reach, 0, 0.1);
      g.strokeStyle = BONE;
      g.lineWidth = 1.8;
      g.setLineDash([2, 5]);
      stroke([at(when(first.end - 6), usual), at(when(between(first.end - 6, last.end + 1, reach)), usual)]);
      g.setLineDash([]);
      g.globalAlpha = shown * ramp(drawn, 0.85, 1);
      g.font = strong;
      const [x, y] = at(when(last.end - 2.5), Math.max(last.load / top, usual));
      if (turned) write(String(last.load), x + 10, y + title * 0.35);
      else write(String(last.load), x, y - (short ? 8 : 14), "center");
    }

    if (view.fitness.shown > 0.004 && view.fitness.drawn > 0) {
      const { shown, drawn } = view.fitness;
      const points = readings.map(({ day, value }) => at(when(day), level(value)));
      const trace = (joined: boolean) => {
        g.beginPath();
        for (let i = 1; i < points.length; i++) {
          if (readings[i].day - readings[i - 1].day > GAP === joined) continue;
          if (joined && i > 1 && readings[i - 1].day - readings[i - 2].day <= GAP) g.lineTo(...points[i]);
          else {
            g.moveTo(...points[i - 1]);
            g.lineTo(...points[i]);
          }
        }
        g.stroke();
      };
      const reach = drawn * along;
      g.save();
      g.beginPath();
      if (turned) g.rect(box.x - 6, box.y - 6, box.width + 12, reach + 6);
      else g.rect(box.x - 6, box.y - 40, reach + 6, box.height + 46);
      g.clip();
      g.strokeStyle = SIGNAL;
      g.lineJoin = "round";
      g.lineWidth = 2;
      g.globalAlpha = shown;
      trace(true);
      g.globalAlpha = shown * 0.8;
      g.lineWidth = 1.3;
      g.setLineDash([3, 5]);
      trace(false);
      g.restore();

      const size = turned ? 18 : title;
      g.font = `500 ${size}px ${fonts.sans}`;
      fitness.marks.forEach((index, i) => {
        const time = when(readings[index].day);
        const [reached, [x, y]] = [Math.min(time, 0.96), points[index]];
        g.globalAlpha = shown * ramp(drawn, reached, reached + 0.04);
        if (time < 0 || g.globalAlpha < 0.004) return;
        for (const [radius, color] of [
          [6.5, NIGHT],
          [4.2, SIGNAL],
        ] as const) {
          g.fillStyle = color;
          g.beginPath();
          g.arc(x, y, radius, 0, Math.PI * 2);
          g.fill();
        }
        // Each number stands where the line isn't: before it starts, past its peak, and after it ends.
        const middle = y + size * 0.35;
        const [tx, ty, align] = turned
          ? ([[x, y - 13, "center"], [x + 13, middle, "left"], [x, y + size + 6, "center"]] as const)[i]
          : ([[x + 14, middle, "left"], [x, y - (short ? 9 : 16), "center"], [x + 11, middle, "left"]] as const)[i];
        g.textAlign = align;
        g.fillStyle = BONE;
        g.fillText(String(readings[index].value), tx, ty);
      });
    }

    if (view.stretches.shown > 0.004) {
      const { shown, drawn } = view.stretches;
      const reach = drawn * along;
      g.font = strong;
      stretches.forEach(({ name, range }, i) => {
        const a = Math.max(0, when(range[0]) * along + (i ? 5 : 0));
        const b = Math.min(along, when(range[1]) * along - (i < stretches.length - 1 ? 5 : 0));
        if (b <= a || reach <= a) return;
        g.globalAlpha = shown * 0.6;
        g.strokeStyle = BONE;
        g.lineWidth = 1;
        const end = Math.min(b, reach);
        if (turned) {
          const [x, middle] = [Math.round(box.x + box.width + 14) - 0.5, (a + b) / 2];
          stroke([[x, box.y + a], [x, box.y + end]]);
          g.globalAlpha = shown * ramp(reach, middle - 24, middle + 8);
          write(name, x - 9, box.y + middle + title * 0.35, "right");
        } else {
          const y = Math.round(box.y - (short ? 8 : 12)) + 0.5;
          stroke([[box.x + a, y], [box.x + end, y]]);
          g.globalAlpha = shown * ramp(reach, a, a + 90);
          write(name, box.x + a, y - (short ? 6 : 10));
        }
      });
    }

    if (view.race.shown > 0.004) {
      const { shown, drawn } = view.race;
      const time = when(run.day + noon);
      const [height, guess] = [run.length * tall, run.length * even(race.guess.share) * tall];
      const [x, y] = at(time, guess);
      const edge = box.x + box.width;

      // What Garmin expected comes first. Then the race itself runs past it.
      const [endX, endY] = at(time, height);
      g.globalAlpha = shown * ramp(drawn, 0, 0.2);
      g.font = small;
      const expected = `Garmin’s guess, ${race.guess.time}`;
      const wide = g.measureText(expected).width;
      if (turned) write(expected, edge, y + 21, "right", "#c9cdd2");
      else {
        // One clear space for both names.
        g.fillStyle = NIGHT;
        g.fillRect(x + 8, Math.min(endY, y - 9) - title, wide + 10, title + 35);
        write(expected, Math.min(x + 13, edge - wide), y + 19, "left", "#c9cdd2");
      }
      g.globalAlpha = shown * ramp(drawn, 0.8, 1);
      g.font = strong;
      const result = `${race.name}, ${race.time}`;
      if (turned) write(result, edge, endY - 8, "right");
      else write(result, Math.min(endX + 13, edge - g.measureText(result).width), Math.min(endY + 2, y - 7));

      g.globalAlpha = shown;
      g.strokeStyle = SIGNAL;
      g.lineWidth = width + 1;
      stroke([at(time, 0), at(time, height * ramp(drawn, 0.12, 0.82))]);

      g.globalAlpha = shown * ramp(drawn, 0, 0.2);
      g.strokeStyle = BONE;
      g.lineWidth = 1.5;
      stroke(turned ? [[x, y - 4], [x, y + 9]] : [[x - 7, y], [x + 26, y]]);
    }
    g.globalAlpha = 1;
  }

  return { draw, lookAt };
}
