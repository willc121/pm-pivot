import {
  dayOf,
  kinds,
  readActivities,
  readReadings,
  spanOf,
  yearsOf,
  type Activity,
  type Fitness,
  type Focus,
  type History,
} from "./chart";

export type Box = { x: number; y: number; width: number; height: number };

export type View = {
  /** Where the lines stand, in CSS pixels. */
  box: Box;
  /** Phones run time down the screen, so each year keeps enough room to read. */
  turned: boolean;
  /** 0 shows every year, 1 shows only the one in focus. */
  zoom: number;
  /** How bright the kind in focus is, and everything else. */
  lit: number;
  rest: number;
  /** How brightly each year is lit on top of that, first to last. */
  years: number[];
  /** How visible the VO2 max line is, and how far across the chart it is drawn. */
  fitness: number;
  drawn: number;
};
export type Fonts = { mono: string; sans: string };

const clamp = (x: number, low = 0, high = 1) => Math.max(low, Math.min(high, x));
const between = (a: number, b: number, t: number) => a + (b - a) * t;
const ramp = (x: number, a: number, b: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Readings further apart than this, in days, are joined by a dotted line. */
const GAP = 75;
/** Where a VO2 max reading sits on the chart, 0 to 1. */
const level = (value: number) => ((value - 40) / 25) * 0.92;

/** Draws the chart at any zoom, with any part of it lit. */
export function createChart(history: History, fitness: Fitness, focus: Focus) {
  const activities = readActivities(history);
  const readings = readReadings(fitness);
  const lists = kinds.map((_, kind) => activities.filter((a) => a.kind === kind));
  const [from, to] = spanOf(history);
  const [start, end] = [dayOf(focus.year), dayOf(focus.year + 1)];
  const longest = Math.max(...activities.filter((a) => a.day >= start && a.day < end).map((a) => a.length));
  // Zooming in on the year in focus leaves one spot on the chart where it is. For the last year that is the right edge.
  const still = (start * (to - from) - from * (end - start)) / (to - from - (end - start));
  const spot = (still - from) / (to - from);

  return (g: CanvasRenderingContext2D, view: View, fonts: Fonts) => {
    const { box, turned, zoom } = view;
    const span = Math.exp(between(Math.log(to - from), Math.log(end - start), zoom));
    /** 0 to 1 along the time that is showing. */
    const when = (day: number) => (day - still) / span + spot;
    const at = (time: number, height: number): [number, number] =>
      turned
        ? [box.x + height * box.width, box.y + time * box.height]
        : [box.x + time * box.width, box.y + (1 - height) * box.height];
    const along = turned ? box.height : box.width;

    // The longest day of all may be in another year, so the year in focus grows to fill the space.
    const grow = between(1, 0.94 / longest, ramp(zoom, 0.6, 1));
    g.lineWidth = clamp((along / span) * 0.7, 1.1, 3.4);
    g.lineCap = "butt";
    const lines = (list: Activity[], alpha: number, since = from, until = to) => {
      if (alpha < 0.004) return;
      g.globalAlpha = alpha;
      g.beginPath();
      for (const { day, length } of list) {
        const time = when(day);
        if (time < 0 || time > 1 || day < since || day >= until) continue;
        g.moveTo(...at(time, 0));
        g.lineTo(...at(time, length * grow));
      }
      g.stroke();
    };
    lists.forEach((list, kind) => {
      g.strokeStyle = kinds[kind].color;
      lines(list, kind === focus.kind ? view.lit : view.rest);
    });
    view.years.forEach((alpha, i) => {
      if (alpha < 0.004) return;
      lists.forEach((list, kind) => {
        g.strokeStyle = kinds[kind].color;
        lines(list, alpha, dayOf(history.firstYear + i), dayOf(history.firstYear + i + 1));
      });
    });

    g.fillStyle = "#aeb4bb";
    g.font = `12px ${fonts.mono}`;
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
    months.forEach((month, i) => label(month, dayOf(focus.year, i), ramp(zoom, 0.75, 1)));

    if (view.fitness > 0.004 && view.drawn > 0) {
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
      const reach = view.drawn * along;
      g.save();
      g.beginPath();
      if (turned) g.rect(box.x - 6, box.y - 6, box.width + 12, reach + 6);
      else g.rect(box.x - 6, box.y - 40, reach + 6, box.height + 46);
      g.clip();
      g.strokeStyle = "#f4702f";
      g.lineJoin = "round";
      g.lineWidth = 2;
      g.globalAlpha = view.fitness;
      trace(true);
      g.globalAlpha = view.fitness * 0.8;
      g.lineWidth = 1.3;
      g.setLineDash([3, 5]);
      trace(false);
      g.restore();

      const short = !turned && box.height < 180;
      const size = turned ? 18 : short ? 15 : 22;
      g.font = `500 ${size}px ${fonts.sans}`;
      fitness.marks.forEach((index, i) => {
        const time = when(readings[index].day);
        const [reached, [x, y]] = [Math.min(time, 0.96), points[index]];
        g.globalAlpha = view.fitness * ramp(view.drawn, reached, reached + 0.04);
        if (time < 0 || g.globalAlpha < 0.004) return;
        for (const [radius, color] of [
          [6.5, "#07090d"],
          [4.2, "#f4702f"],
        ] as const) {
          g.fillStyle = color;
          g.beginPath();
          g.arc(x, y, radius, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = "#f4f4f1";
        // Each number stands where the line isn't: before it starts, past its peak, and after it ends.
        const middle = y + size * 0.35;
        const [tx, ty, align] = turned
          ? ([[x, y - 13, "center"], [x + 13, middle, "left"], [x, y + size + 6, "center"]] as const)[i]
          : ([[x + 14, middle, "left"], [x, y - (short ? 9 : 16), "center"], [x + 11, middle, "left"]] as const)[i];
        g.textAlign = align;
        g.fillText(String(readings[index].value), tx, ty);
      });
    }
    g.globalAlpha = 1;
  };
}
