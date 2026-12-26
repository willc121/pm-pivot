import { clamp, isStill, onFrame, PINNED } from "../frame";
import { isPaused } from "../motion";
import { ADVANCE, ASPECT, LIFT, symbol } from "./letters";
import { luck, mix, ramp, random, shuffle } from "./math";
import type { Sealed } from "./sealed";

/** A message on the wall. `far` is how far it is from the big one, where 1 is the corner. */
type Line = { side: number; x: number; y: number; far: number; luck: number; says: string; hidden: string };

const [BONE, STEEL, SIGNAL] = [
  [244, 244, 241],
  [156, 166, 180],
  [244, 112, 47],
];
const labels = [
  ["Sent with older encryption", "Now they can read it."],
  ["Sent with quantum-safe encryption", "They still can’t read it."],
];
/** Seconds before the attempt starts, and until everything has settled. */
const DELAY = 0.7;
const DONE = 3;

const ink = (from: number[], to: number[], t: number, alpha: number) =>
  `rgb(${from.map((c, i) => Math.round(mix(c, to[i], t))).join(" ")} / ${clamp(alpha).toFixed(3)})`;
/** When the attempt gets somewhere. */
const arrival = (far: number) => 0.34 + 0.95 * far ** 0.82;

/**
 * The homepage's picture: one wall of saved messages in two halves. Once it's picked, both halves get the same attempt. The
 * half sent with older encryption opens, and the other one doesn't. Returns a way to stop.
 */
export function drawPicture(canvas: HTMLCanvasElement, { lines: says, older, safe }: Sealed) {
  const g = canvas.getContext("2d");
  const item = canvas.closest("[data-reveal]");
  if (!g || !item) return () => {};
  const mono = getComputedStyle(canvas).fontFamily;
  const sans = getComputedStyle(item).fontFamily;
  const wide = window.matchMedia(PINNED);
  /** In the homepage's pinned list, only the picked picture shows. */
  const listed = !!canvas.closest(".work");
  const orders = [0, 1].map(() => shuffle(says.map((_, i) => i).slice(1)));

  let size = { w: 0, h: 0, dpr: 1, cell: 0, row: 0, top: 0, seam: 0, stacked: false };
  let big = { cell: 0, row: 0, columns: 0, half: 0, type: 17, above: 0, below: 0, spots: [] as number[][] };
  let lines: Line[] = [];
  let time = 0;
  /** Seconds since it was picked, and since it stopped being. */
  let picked = 0;
  let dropped = 1;

  function layOut() {
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio || 1, w < 700 ? 3 : 2);
    [canvas.width, canvas.height] = [Math.round(w * dpr), Math.round(h * dpr)];
    const snap = (length: number) => Math.round(length * dpr) / dpr;
    const style = getComputedStyle(canvas);
    /** In the homepage's list, a phone held upright may only have room for a short one. */
    const short = !!style.getPropertyValue("--short");
    // The wall is as fine as it is on the project's own page.
    const stacked = short || w / h < 1.2;
    const cell = snap(stacked ? clamp(w / 60, 6.2, 9) : clamp(w / 180, 6.4, 14));
    const row = snap(cell * ASPECT);
    const top = parseFloat(style.getPropertyValue("--top")) || 0;
    const middle = (top + h) / 2;
    const seam = stacked ? middle : w / 2;
    size = { w, h, dpr, cell, row, top, seam, stacked };

    // The example takes two lines, as big as the wall leaves room for. In a short picture, one line comes out bigger.
    const type = w < 700 ? 15 : 17;
    const edge = clamp(w * 0.028, 20, 56);
    const tall = stacked ? (h - top) / 2 : h - top;
    const two = Math.min((w * (stacked ? 0.8 : 0.33)) / 15 / cell, (tall - 4 * type - (stacked ? 7 : 8) * row) / 2 / row);
    const one = Math.min((w - 2 * edge) / says[0].length / cell, (tall - 2 * type) / row);
    const flat = short && one > two;
    const columns = flat ? says[0].length : 15;
    const grow = clamp(flat ? one : two, 1, 3.4);
    const wideAs = columns * cell * grow;
    /** How far it reaches up and down from its middle, and how far the wall stays away. */
    const half = (row * grow) / (flat ? 2 : 1);
    const clear = flat ? Math.round((half + 2 * type) / row) * row - 0.01 : half + 2 * type + 4;
    // With hardly any height, there's only room for the words above it.
    const bare = flat && tall < 2 * half + 3 * type;
    const down = bare ? type / 2 : 0;
    // If the wall has an odd line left over, it goes by the seam, where it shows.
    const out = flat && Math.floor((tall - 2 * clear - 4) / row) % 2 > 0 ? row / 2 : 0;
    const spots = stacked
      ? [[edge + wideAs / 2, (top + middle) / 2 + down - out], [edge + wideAs / 2, (middle + h) / 2 + down + out]]
      : [[w / 4, middle - 4], [(w * 3) / 4, middle - 4]];
    const [above, below] = flat ? [0.6, bare ? 0 : 1.3] : [0.95, 1.6];
    big = { cell: cell * grow, row: row * grow, columns, half, type, above, below, spots };

    // Everyone else's messages, in lines that keep clear of it.
    const hole = [stacked ? w : wideAs / 2 + 2 * cell, clear];
    const reach = stacked ? Math.hypot(w / 2, (h - top) / 4) : Math.hypot(w / 4, (h - top) / 2);
    lines = [];
    spots.forEach(([cx, cy], side) => {
      const pile = [...orders[side]];
      const from = stacked || !side ? -2 * cell : seam + 3 * cell;
      const to = stacked || side ? w : seam - 3 * cell;
      const [first, last] = stacked ? [side ? seam : 0, side ? h : seam] : [0, h];
      const fill = (y: number, x: number, end: number) => {
        // Too few messages are short enough for a sliver.
        if (end - x < 9 * cell) return;
        while (x < end) {
          if (!pile.length) pile.push(...orders[side]);
          // It can run off the side of the screen, but not into something else.
          const place = end < w ? pile.findIndex((i) => x + says[i].length * cell <= end) : 0;
          if (place < 0) return;
          const [i] = pile.splice(place, 1);
          const hidden = (side ? safe : older)[i];
          const long = hidden.length * cell;
          const [dx, dy] = [Math.max(x - cx, 0, cx - x - long), y + row / 2 - cy];
          lines.push({ side, x, y, far: Math.hypot(dx, dy) / reach, luck: luck(lines.length, side + 3), says: side ? "" : says[i], hidden });
          x += long + (3 + random(3)) * cell;
        }
      };
      for (let n = -Math.ceil((cy - first) / row); cy + (n + 1) * row <= last - 4; n++) {
        const y = cy + n * row;
        if (y < first) continue;
        const start = from - (from < 0 ? random(14) * cell : 0);
        if (y + row > cy - hole[1] && y < cy + hole[1]) {
          if (stacked) continue;
          fill(y, start, cx - hole[0]);
          fill(y, cx + hole[0], to);
        } else fill(y, start, to);
      }
    });
  }

  function paint(wave: number, still: boolean) {
    const { w, h, dpr, cell, row, top, seam, stacked } = size;
    g!.setTransform(dpr, 0, 0, dpr, 0, 0);
    g!.clearRect(0, 0, w, h);
    const write = (text: string, x: number, y: number, em: number) => g!.fillText(text, x, y + em * LIFT);
    const fade = (y: number) => (top ? ramp(y, top * 0.7, top + 36) : ramp(y, 0, 30)) * ramp(h - y, 0, stacked ? 30 : 110);
    // The wall goes quiet for the attempt.
    const hush = ramp(wave, 0, 0.12) * (1 - ramp(wave, 0.9, 1.7));
    const em = cell / ADVANCE;
    g!.font = `${em}px ${mono}`;
    lines.forEach((line, n) => {
      const { side, x, y, far, says, hidden } = line;
      const cloud = 0.5 + 0.5 * Math.sin(x * 0.0043 + time * 0.23) * Math.sin(y * 0.013 - time * 0.17 + side * 2);
      const since = wave > 0 ? wave - arrival(far) - line.luck * 0.09 : -1;
      const shown = fade(y + row / 2);
      if (shown <= 0) return;
      if (!side && since > 0) {
        const settled = Math.floor((since - 0.1) / 0.0085);
        const heat = Math.exp(-Math.max(since - 0.2, 0) * 4.2);
        // Afterward it lights up a message here and there, as if someone is reading through them.
        const turn = time * 0.17 + line.luck * 7;
        const part = turn % 1;
        const reading = !still && luck(n, Math.floor(turn)) > 0.9 ? ramp(part, 0, 0.05) * ramp(1 - part, 0, 0.4) : 0;
        g!.fillStyle = ink(BONE, SIGNAL, heat, mix(mix(0.5, 0.86, line.luck) * mix(0.72, 1.06, cloud), 1, Math.max(heat, reading)) * shown);
        write(settled >= says.length ? says : says.slice(0, Math.max(0, settled)) + Array.from(says.slice(Math.max(0, settled)), symbol).join(""), x, y, em);
        return;
      }
      // A few letters change at a time. Each one is still a real encrypted one, from somewhere else in the line.
      const beat = Math.floor(time * 3 + line.luck * 9);
      const swaps = still ? "" : Array.from(hidden, (c, i) => (luck(n * 61 + i, beat) < 0.05 ? hidden[(i * 7 + beat) % hidden.length] : c)).join("");
      g!.fillStyle = ink(STEEL, STEEL, 0, mix(0.26, 0.62, line.luck ** 2) * mix(0.55, 1.35, cloud) * (1 - 0.7 * hush) * shown);
      write(swaps || hidden, x, y, em);
      // It starts the same way on this side, and dies out.
      const push = side && since > 0 ? Math.exp(-far * 3.6) * ramp(since, 0.62, 0.05) * 1.4 : 0;
      if (push <= 0.03) return;
      g!.fillStyle = ink(SIGNAL, SIGNAL, 0, Math.min(1, push * 1.3) * shown);
      write(Array.from(hidden, () => (Math.random() < push ? symbol() : " ")).join(""), x, y, em);
    });

    // The same message on both sides.
    const [text, size2] = [says[0], big.cell / ADVANCE];
    big.spots.forEach(([cx, cy], side) => {
      const left = cx - (big.columns * big.cell) / 2;
      const saved = (side ? safe : older)[0];
      g!.font = `${size2}px ${mono}`;
      Array.from(text, (c, i) => {
        // The space where it wraps.
        if (i === big.columns) return;
        const [line, column] = i > big.columns ? [1, i - big.columns - 1] : [0, i];
        const order = i / (text.length - 1);
        const tried = wave > 0 && (!side || wave < 0.5 + luck(i, 5) * 0.42);
        const opened = !side && wave > 0.32 + order * 0.32;
        const beat = Math.floor(time * 2.4 + ((i * 7) % 11) * 0.31);
        const swapped = !still && luck(i * 31, beat) < 0.06 ? saved[(i * 5 + beat) % saved.length] : saved[i];
        g!.fillStyle = tried ? ink(SIGNAL, SIGNAL, 0, 1) : ink(BONE, BONE, 0, 1);
        write(opened ? c : tried ? symbol() : swapped, left + column * big.cell, cy - big.half + line * big.row, size2);
      });
      const [sent, fate] = labels[side];
      g!.font = `500 ${big.type}px ${sans}`;
      g!.fillStyle = ink(BONE, BONE, 0, 1);
      g!.fillText(sent, left, cy - big.half - big.type * big.above);
      g!.font = `400 ${big.type}px ${sans}`;
      g!.fillStyle = ink(BONE, BONE, 0, (side ? 0.72 : 1) * ramp(wave, side ? 1.15 : 0.75, side ? 1.45 : 1.05));
      if (big.below) g!.fillText(fate, left, cy + big.half + big.type * big.below);
    });

    const line = g!.createLinearGradient(0, stacked ? 0 : top, stacked ? w : 0, stacked ? 0 : h - 20);
    const edges = stacked ? [0.2, 0.2, 0.2] : [0, 0.2, 0];
    edges.forEach((alpha, i) => line.addColorStop([0, 0.3, 1][i], ink(BONE, BONE, 0, alpha)));
    g!.fillStyle = line;
    if (stacked) g!.fillRect(0, Math.round(seam), w, 1);
    else g!.fillRect(Math.round(seam), top, 1, h - top - 20);
  }

  const still = isStill();
  let ready = false;
  let near = false;
  const redraw = () => {
    if (!ready) return;
    layOut();
    if (size.w) paint(still ? DONE : picked - DELAY, still);
  };
  const resized = new ResizeObserver(redraw);
  const seen = new IntersectionObserver(([entry]) => (near = entry.isIntersecting));
  resized.observe(canvas);
  seen.observe(canvas);
  let left = false;
  Promise.allSettled([`20px ${mono}`, `400 20px ${sans}`, `500 20px ${sans}`].map((font) => document.fonts.load(font))).then(() => {
    ready = !left;
    redraw();
  });

  const stop = still
    ? () => {}
    : onFrame(({ dt }) => {
        const on = item.hasAttribute("data-on");
        dropped = on ? 0 : dropped + dt;
        if (!on && listed && wide.matches && dropped > 0.4) {
          picked = 0;
          return;
        }
        if (!ready || !near || !size.w) return;
        if (on) picked = Math.min(DELAY + DONE, picked + dt);
        // The homepage has a button that stops things from moving on their own.
        if (!isPaused()) time += dt;
        paint(picked - DELAY, false);
      });
  return () => {
    left = true;
    stop();
    resized.disconnect();
    seen.disconnect();
  };
}
