// The dots under each plan at its third stop. One dot is one day. White made the limit, and orange is past it.
import { clamp } from "../frame";
import { limits } from "./days";
import { costs, planIds } from "./plans";

/** All three plans share this scale. In minutes after the plane broke down. The longest day anywhere takes 8 h 19. */
export const SCALE = { from: 150, to: 540 };
/** Where a time is on it, from 0 to 1. */
export const across = (takes: number) => (takes - SCALE.from) / (SCALE.to - SCALE.from);

type Size = { width: number; height: number };
/** How far a pile can stick out past the ends of its scale, in pixels. */
export const SPARE = 12;
/** How wide a stack of all the days should get at most, in minutes on the scale. */
const WIDEST = 48;
/**
 * All of the days can be in one stack, with its middle at the planned time. This is how many columns it can have without running off the
 * left edge.
 */
const most = (width: number, pitch: number) =>
  2 * Math.floor((SPARE + across(Math.min(...planIds.map((id) => costs(id).hospital))) * width) / pitch) - 1;
/** How high the dots get once some of them take `minutes` longer than planned, in pixels. It's a bit bumpy, so there are two rows to spare. */
export const tailOf = (days: number, minutes: number, width: number, pitch: number) =>
  (Math.ceil((days * pitch * (SCALE.to - SCALE.from)) / (minutes * width)) + 2) * pitch;
/**
 * A dot with the space next to it, in pixels. It's as large as it can be, and fits the screen's own. With `tail`, the days that take that
 * many minutes longer than planned stay under that height.
 */
export function pitchOf(days: number, { width, height }: Size, density: number, tail?: { minutes: number; height: number }) {
  const pixels = clamp(density, 1, 3);
  const columns = (cell: number) => Math.ceil(days / Math.floor((height * pixels) / cell));
  const large = (cell: number) =>
    (columns(cell) * cell) / pixels > (WIDEST / (SCALE.to - SCALE.from)) * width ||
    (!!tail && tailOf(days, tail.minutes, width, cell / pixels) > tail.height);
  let cell = Math.round(2 * pixels);
  while (cell > 2 && large(cell)) cell--;
  // At one pixel there's no space between them anymore.
  return (columns(cell) > most(width, cell / pixels) ? 1 : cell) / pixels;
}
/** How high a pile has to be, so all of the days fit in one stack. */
export function leastHigh(days: number, width: number, density: number) {
  const pixels = clamp(density, 1, 3);
  return Math.ceil(Math.ceil(days / most(width, 1 / pixels)) / pixels);
}
/** How many dots fit on top of each other. */
export const rowsOf = (height: number, pitch: number) => Math.max(1, Math.floor(height / pitch + 1e-6));
/**
 * Which column and row each day is in, and how many are in each column. A column is `step` minutes wide, and column 0 starts at the
 * limit. Once a column is full, the next day goes to the closest one with room on the same side of the limit, so the middle of a stack
 * stays at its time.
 */
export function stack(takes: ArrayLike<number>, step: number, rows: number) {
  const [column, row] = [new Int16Array(takes.length), new Int16Array(takes.length)];
  const columns = new Map<number, number>();
  for (let day = 0; day < takes.length; day++) {
    const late = takes[day] > limits.patient;
    const own = Math.ceil((takes[day] - limits.patient) / step - 1e-6) - 1;
    let [at, far] = [late ? Math.max(own, 0) : own, 0];
    while (at < 0 === late || (columns.get(at) ?? 0) >= rows) {
      // One to the left, one to the right, two to the left, and so on.
      far = far < 0 ? -far : -far - 1;
      at = own + far;
    }
    column[day] = at;
    row[day] = columns.get(at) ?? 0;
    columns.set(at, row[day] + 1);
  }
  return { column, row, columns };
}

const [BONE, SIGNAL] = [[244, 244, 241], [244, 112, 47]];
/** From white to orange, in steps. */
export const COLORS = Array.from({ length: 7 }, (_, i) => BONE.map((c, k) => Math.round(c + ((SIGNAL[k] - c) * i) / 6)).join(" "));

/**
 * Draws dots on top of each other, white or orange ones. All of a column is one picture, because there are thousands of dots. Between them
 * it isn't quite dark, or from further away they'd look dimmer than they are.
 */
function createDots(paint: CanvasRenderingContext2D) {
  const colors = [COLORS[0], COLORS.at(-1)!];
  const strips = colors.map(() => document.createElement("canvas"));
  let cell = 1;
  return {
    /** `size` is how many of the screen's pixels each dot gets, and a column has at most `rows` of them. */
    resize(size: number, rows: number) {
      cell = size;
      const dot = Math.max(1, cell - Math.max(1, Math.round(cell * 0.2)));
      strips.forEach((strip, i) => {
        [strip.width, strip.height] = [cell, cell * rows];
        const brush = strip.getContext("2d")!;
        brush.fillStyle = `rgb(${colors[i]} / 0.7)`;
        brush.fillRect(0, 0, cell, strip.height);
        brush.fillStyle = `rgb(${colors[i]})`;
        for (let row = 0; row < rows; row++) brush.fillRect(0, row * cell, dot, dot);
      });
    },
    draw(late: boolean, x: number, y: number, count = 1) {
      if (count) paint.drawImage(strips[Number(late)], 0, 0, cell, count * cell, x, y, cell, count * cell);
    },
  };
}
function fit(canvas: HTMLCanvasElement, width: number, height: number, pixels: number) {
  canvas.width = Math.round(width * pixels);
  canvas.height = Math.round(height * pixels);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
}

/** Draws a plan's days by how long the patient took. */
export function createPile(canvas: HTMLCanvasElement) {
  const paint = canvas.getContext("2d")!;
  const dots = createDots(paint);
  let size = { width: 0, height: 0, pitch: 2, pixels: 1, spare: 0 };
  let takes: number[] = [];
  let places = stack([], 1, 1);
  let stale = true;

  const place = () => {
    const { width, height, pitch } = size;
    places = stack(takes, ((SCALE.to - SCALE.from) / width) * pitch, rowsOf(height, pitch));
    stale = true;
  };
  /** Where the first column after the limit starts, in the screen's own pixels. */
  const limit = () => Math.round((size.spare + across(limits.patient) * size.width) * size.pixels);

  return {
    /** `spare` is how far a stack may stick out past the ends of the scale. */
    resize(next: Size & { spare: number; pitch: number }, density: number) {
      const pixels = clamp(density, 1, 3);
      if (size.width === next.width && size.height === next.height && size.pitch === next.pitch && size.pixels === pixels) return;
      size = { ...next, pixels };
      fit(canvas, next.width + 2 * next.spare, next.height, pixels);
      dots.resize(Math.round(size.pitch * pixels), rowsOf(size.height, size.pitch));
      place();
    },
    show(next: number[]) {
      takes = next;
      place();
    },
    /** Where the first of them is, in pixels from the start of the scale. */
    start: () => limit() / size.pixels - size.spare + places.column.reduce((least, column) => Math.min(least, column), Infinity) * size.pitch,
    /** `light` says how bright each day is, from 0 to 1. Without it they all are. */
    draw(light: ((day: number) => number) | null) {
      if (!stale && !light) return;
      // Once more after the last one lights up.
      stale = !!light;
      const cell = Math.round(size.pitch * size.pixels);
      const from = limit();
      paint.globalAlpha = 1;
      paint.clearRect(0, 0, canvas.width, canvas.height);
      if (!light) {
        for (const [column, count] of places.columns) dots.draw(column >= 0, from + column * cell, canvas.height - count * cell, count);
        return;
      }
      places.column.forEach((column, day) => {
        paint.globalAlpha = light(day);
        dots.draw(column >= 0, from + column * cell, canvas.height - (places.row[day] + 1) * cell);
      });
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
  const dots = createDots(paint);
  let [count, rows, cell, drawn] = [0, 1, 0, -1];
  return {
    resize(days: number, width: number, pitch: number, density: number) {
      const pixels = clamp(density, 1, 3);
      const next = blockOf(days, width, pitch);
      if (count === days && rows === next.rows && cell === Math.round(pitch * pixels)) return;
      [count, rows, cell, drawn] = [days, next.rows, Math.round(pitch * pixels), -1];
      fit(canvas, next.columns * pitch, rows * pitch, pixels);
      dots.resize(cell, rows);
    },
    /** `helped` is how many days they get one in time. */
    draw(helped: number) {
      if (helped === drawn) return;
      drawn = helped;
      paint.clearRect(0, 0, canvas.width, canvas.height);
      // One column has both of them.
      for (let from = 0; from < count; from += rows) {
        const [x, all, white] = [(from / rows) * cell, Math.min(rows, count - from), clamp(helped - from, 0, Math.min(rows, count - from))];
        dots.draw(false, x, 0, white);
        dots.draw(true, x, white * cell, all - white);
      }
    },
  };
}
