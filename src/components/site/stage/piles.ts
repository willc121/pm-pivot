// The dots under each plan at its third stop. One dot is one day. White made the limit, and orange is past it.
import { clamp } from "../frame";
import { limits, odds } from "./days";
import { costs, planIds } from "./plans";

/** All three plans share this scale. In minutes after the plane broke down. */
export const SCALE = { from: 150, to: 480 };
/** Where a time is on it, from 0 to 1. */
export const across = (takes: number) => (takes - SCALE.from) / (SCALE.to - SCALE.from);

type Size = { width: number; height: number };
/** How far a pile can stick out past the ends of its scale, in pixels. */
export const SPARE = 12;
/** How wide a stack of all the days should get at most, in minutes on the scale. */
const WIDEST = 48;
/** All of the days can be in one stack, and it ends at the planned time. This is how wide it can get without running off the left edge. */
const before = (width: number) => SPARE + across(Math.min(...planIds.map((id) => costs(id).hospital))) * width;
/** A dot with the space next to it, in pixels. It's as large as it can be, and fits the screen's own. */
export function pitchOf(days: number, { width, height }: Size, density: number) {
  const pixels = clamp(density, 1, 3);
  const wide = (cell: number) => (Math.ceil(days / Math.floor((height * pixels) / cell)) * cell) / pixels;
  let cell = Math.round(2 * pixels);
  while (cell > 2 && wide(cell) > (WIDEST / (SCALE.to - SCALE.from)) * width) cell--;
  // At one pixel there's no space between them anymore.
  return (wide(cell) > before(width) ? 1 : cell) / pixels;
}
/** How high a pile has to be, so all of the days fit in one stack. */
export function leastHigh(days: number, width: number, density: number) {
  const pixels = clamp(density, 1, 3);
  return Math.ceil(Math.ceil(days / Math.floor(before(width) * pixels)) / pixels);
}
/** How many dots fit on top of each other. */
export const rowsOf = (height: number, pitch: number) => Math.max(1, Math.floor(height / pitch + 1e-6));
/** How high the dots get when the repair runs late and the days spread out, in pixels. */
export function tailOf(days: number, size: Size, density: number) {
  const pitch = pitchOf(days, size, density);
  return (Math.ceil(days / (((odds.late / (SCALE.to - SCALE.from)) * size.width) / pitch)) + 3) * pitch;
}

/**
 * Which column and row each day is in. A column is `step` minutes wide, and column 0 starts at the limit. Every stack ends at its time:
 * once a column is full, the next days go to the one before it.
 */
export function stack(takes: ArrayLike<number>, step: number, rows: number) {
  const order = Array.from(takes, (_, day) => day).sort((a, b) => takes[b] - takes[a] || a - b);
  const [column, row] = [new Int16Array(takes.length), new Int16Array(takes.length)];
  let [at, high] = [Infinity, 0];
  for (const day of order) {
    const own = Math.ceil((takes[day] - limits.patient) / step - 1e-6) - 1;
    if (own < at) [at, high] = [own, 0];
    else if (high === rows) [at, high] = [at - 1, 0];
    column[day] = at;
    row[day] = high++;
  }
  return { column, row };
}

const ease = (x: number) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
const [BONE, SIGNAL] = [[244, 244, 241], [244, 112, 47]];
/** From white to orange, in steps. */
export const COLORS = Array.from({ length: 7 }, (_, i) => BONE.map((c, k) => Math.round(c + ((SIGNAL[k] - c) * i) / 6)).join(" "));

/** A dot in each of those colors. Between the dots it isn't quite dark, or from further away they'd look dimmer than they are. */
function createDots() {
  const sprites = COLORS.map(() => document.createElement("canvas"));
  return {
    sprites,
    /** `cell` is how many of the screen's pixels each one gets. */
    resize(cell: number) {
      const dot = Math.max(1, cell - Math.max(1, Math.round(cell * 0.2)));
      sprites.forEach((sprite, i) => {
        sprite.width = sprite.height = cell;
        const brush = sprite.getContext("2d")!;
        brush.fillStyle = `rgb(${COLORS[i]} / 0.7)`;
        brush.fillRect(0, 0, cell, cell);
        brush.fillStyle = `rgb(${COLORS[i]})`;
        brush.fillRect(0, 0, dot, dot);
      });
    },
  };
}
function fit(canvas: HTMLCanvasElement, width: number, height: number, pixels: number) {
  canvas.width = Math.round(width * pixels);
  canvas.height = Math.round(height * pixels);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
}

/** How long the dots take to slide to their new places. In seconds. The last ones start `LAG` later. */
const SLIDE = 0.68;
const LAG = 0.2;

/** Draws a plan's days by how long the patient took, and slides them to new places. */
export function createPile(canvas: HTMLCanvasElement) {
  const paint = canvas.getContext("2d")!;
  const dots = createDots();
  let size = { width: 0, height: 0, pitch: 2, pixels: 1, spare: 0 };
  let takes: number[] = [];
  let from = { x: new Float32Array(), y: new Float32Array(), late: new Float32Array() };
  let to = from;
  /** How long it has been sliding. It's done at `SLIDE + LAG`. */
  let time = Infinity;
  let stale = true;

  const settle = () => {
    const { width, height, pitch, pixels, spare } = size;
    const limit = Math.round((spare + across(limits.patient) * width) * pixels) / pixels;
    const { column, row } = stack(takes, ((SCALE.to - SCALE.from) / width) * pitch, rowsOf(height, pitch));
    return {
      x: Float32Array.from(column, (c) => limit + c * pitch),
      y: Float32Array.from(row, (r) => height - (r + 1) * pitch),
      late: Float32Array.from(takes, (time) => Number(time > limits.patient)),
    };
  };
  const part = (day: number) => ease((time - LAG * ((day * 0.618034) % 1)) / SLIDE);
  const between = (key: "x" | "y" | "late", day: number, p: number) => from[key][day] + (to[key][day] - from[key][day]) * p;

  return {
    /** `spare` is how far a stack may stick out past the ends of the scale. */
    resize(days: number, next: Size & { spare: number }, density: number) {
      const pixels = clamp(density, 1, 3);
      if (size.width === next.width && size.height === next.height && size.pixels === pixels) return;
      size = { ...next, pitch: pitchOf(days, next, density), pixels };
      fit(canvas, next.width + 2 * next.spare, next.height, pixels);
      dots.resize(Math.round(size.pitch * pixels));
      if (takes.length) from = to = settle();
      stale = true;
    },
    /** Sends every dot to its new place. Without `slide` they're there at once. */
    show(next: number[], slide: boolean) {
      const last = to;
      const now = slide && {
        x: last.x.map((_, day) => between("x", day, part(day))),
        y: last.y.map((_, day) => between("y", day, part(day))),
        late: last.late.map((_, day) => between("late", day, part(day))),
      };
      takes = next;
      to = settle();
      from = now || to;
      time = now ? 0 : Infinity;
      stale = true;
    },
    /** Where the first of them is going to be, in pixels from the start of the scale. */
    start: () => to.x.reduce((least, x) => Math.min(least, x), Infinity) - size.spare,
    /** `light` says how bright each day is, from 0 to 1. Without it they all are. */
    draw(dt: number, light: ((day: number) => number) | null) {
      if (time < SLIDE + LAG) {
        time += dt;
        stale = true;
      }
      if (!stale && !light) return;
      // Once more after the last one lights up.
      stale = !!light;
      const { pixels } = size;
      const sliding = time < SLIDE + LAG;
      paint.globalAlpha = 1;
      paint.clearRect(0, 0, canvas.width, canvas.height);
      for (let day = 0; day < takes.length; day++) {
        const p = sliding ? part(day) : 1;
        paint.globalAlpha = light ? light(day) : 1;
        paint.drawImage(dots.sprites[Math.round(between("late", day, p) * 6)], between("x", day, p) * pixels, between("y", day, p) * pixels);
      }
    },
  };
}

/** How many columns and rows a block of this many days has, if it's as wide as it can be. */
export const blockOf = (count: number, width: number, pitch: number) => {
  const rows = Math.ceil(count / Math.floor(width / pitch));
  return { columns: Math.ceil(count / rows), rows };
};
/** The next person's days: the same dots in one block. The days they get a helicopter in time come first. */
export function createBlock(canvas: HTMLCanvasElement) {
  const paint = canvas.getContext("2d")!;
  const dots = createDots();
  let [count, rows, cell, drawn] = [0, 1, 0, -1];
  return {
    resize(days: number, width: number, pitch: number, density: number) {
      const pixels = clamp(density, 1, 3);
      const next = blockOf(days, width, pitch);
      if (count === days && rows === next.rows && cell === Math.round(pitch * pixels)) return;
      [count, rows, cell, drawn] = [days, next.rows, Math.round(pitch * pixels), -1];
      fit(canvas, next.columns * pitch, rows * pitch, pixels);
      dots.resize(cell);
    },
    /** `helped` is how many days they get one in time. */
    draw(helped: number) {
      if (helped === drawn) return;
      drawn = helped;
      paint.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < count; i++) {
        paint.drawImage(dots.sprites[i < helped ? 0 : 6], Math.floor(i / rows) * cell, (i % rows) * cell);
      }
    },
  };
}
