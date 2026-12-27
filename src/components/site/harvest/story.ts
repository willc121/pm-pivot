import { groups } from "@/content/readiness";
import { clamp } from "../frame";
import { symbol } from "./letters";
import { ease, luck, mix, ramp } from "./math";
import { machines, parts, type Part } from "./timeline";
import type { View } from "./view";

type Rect = [x: number, y: number, size: number];
type Color = [number, number, number];
type Dot = {
  group: number;
  big: boolean;
  ready: boolean;
  luck: number;
  swirl: number;
  /** Its seat in the big square, and how far that is from the middle. */
  column: number;
  row: number;
  away: number;
  inRow: number;
  inColumn: number;
};

/** 729 is 27 times 27. */
const SIDE = 27;
const MIDDLE = (SIDE - 1) / 2;
const BONE: Color = [244, 244, 241];
const STEEL: Color = [150, 160, 174];
const SIGNAL: Color = [244, 112, 47];
const NIGHT: Color = [7, 9, 13];
/** The most anyone has put together so far. */
const BUILT = 6100;
const SMALLEST = machines[machines.length - 1];

const css = ([r, g, b]: Color, alpha: number) => `rgb(${r} ${g} ${b} / ${alpha.toFixed(3)})`;
const blend = (a: Color, b: Color, t: number) => a.map((c, i) => mix(c, b[i], t)) as Color;

/** One for every website. */
export const dots: Dot[] = groups
  .flatMap(({ network, other }, group) =>
    [other, network].flatMap((counts, big) =>
      counts.flatMap((count, not) => Array.from({ length: count }, () => ({ group, big: !!big, ready: !not }))),
    ),
  )
  .map((dot, i) => ({ ...dot, luck: luck(i, 1), swirl: luck(i, 2) - 0.5, column: 0, row: 0, away: 0, inRow: 0, inColumn: 0 }));

/** The one the camera goes into: a website that isn't ready. It's also the middle of the square. */
const hero = dots.findIndex((dot) => !dot.ready && !dot.big && groups[dot.group].name === "City sites");
{
  // In the big square, kinds stay roughly together.
  const order = dots.map((_, i) => i).sort((a, b) => dots[a].group + dots[a].luck * 1.7 - dots[b].group - dots[b].luck * 1.7);
  const middle = (dots.length - 1) / 2;
  order[order.indexOf(hero)] = order[middle];
  order[middle] = hero;
  order.forEach((i, seat) => {
    const [column, row] = [seat % SIDE, Math.floor(seat / SIDE)];
    Object.assign(dots[i], { column, row, away: Math.hypot(column - MIDDLE, row - MIDDLE) / Math.hypot(MIDDLE, MIDDLE) });
  });
  // In a row, ready ones come first. Ones that aren't on a big network lead, so when the row splits they barely move.
  groups.forEach((_, group) => {
    const row = dots
      .filter((dot) => dot.group === group)
      .sort((a, b) => Number(b.ready) - Number(a.ready) || Number(a.big) - Number(b.big));
    row.forEach((dot, i) => (dot.inRow = i));
    for (const big of [false, true]) row.filter((dot) => dot.big === big).forEach((dot, i) => (dot.inColumn = i));
  });
}
const longest = (place: (dot: Dot) => number) => Math.max(...dots.map(place)) + 1;
const LONGEST = {
  row: longest((dot) => dot.inRow),
  other: longest((dot) => (dot.big ? 0 : dot.inColumn)),
  network: longest((dot) => (dot.big ? dot.inColumn : 0)),
};

/** 729 squares and one machine, drawn from nothing but the scroll position. */
export function createStory(root: HTMLElement) {
  const find = <T extends HTMLElement>(selector: string, from: ParentNode = root) => from.querySelector<T>(selector)!;
  const sections = (Object.keys(parts) as Part[]).map((name) => ({ name, el: find(`[data-part=${name}]`), on: false }));
  const part = Object.fromEntries(sections.map(({ name, el }) => [name, el])) as Record<Part, HTMLElement>;
  const captions = [...part.machine.querySelectorAll<HTMLElement>("[data-size]")];
  const ticks = [...part.machine.querySelectorAll<HTMLElement>(".ruler i")];
  const kinds = find(".harvest-kinds");
  const key = find(".key", kinds);
  const names = [...kinds.querySelectorAll<HTMLElement>("li")];
  const splitFigure = find(".figure", part.network);

  let view: View;
  let block: Rect[] = [];
  let rows: Rect[] = [];
  let columns: Rect[] = [];
  let stage = { cx: 0, cy: 0, full: 0, seam: 0, breaks: [] as [number, number][] };
  let pattern = { step: 1, tile: document.createElement("canvas") };
  let from: Rect[] | null = null;
  let still = false;
  let progress = 0;
  let shownMachine = -1;
  const last = new Float32Array(dots.length * 2).fill(NaN);
  const playing = new Map<Element, number>();

  /** Flickers a number through the site's symbols while it settles, the way its links do. */
  function scramble(figure: Element, text?: string) {
    const [symbols, word] = figure.children;
    if (text !== undefined) word.textContent = text;
    symbols.replaceChildren();
    if (still) playing.delete(figure);
    else playing.set(figure, performance.now());
  }
  function flicker() {
    for (const [figure, start] of playing) {
      const [symbols, word] = figure.children;
      const text = word.textContent!;
      const t = (performance.now() - start) / 460;
      if (t >= 1) {
        symbols.replaceChildren();
        playing.delete(figure);
        continue;
      }
      const settled = Math.floor(t * text.length);
      const cells = [...text.slice(settled)].map(() => Object.assign(document.createElement("span"), { textContent: symbol() }));
      symbols.replaceChildren(text.slice(0, settled), ...cells);
    }
  }

  function measure(next: View) {
    view = next;
    const { w, h, H, dpr, stacked, edge, bar } = view;
    const snap = (v: number) => Math.round(v * dpr) / dpr;
    const flat = h < 500;
    const top = snap(bar + (stacked ? 14 : flat ? 2 : clamp(h * 0.03, 16, 40)));
    const under = Math.min(
      ...sections.flatMap(({ el }) => [".figure", ".say"].map((name) => el.offsetTop + find(name, el).offsetTop)),
    );
    const room = under - top - (stacked ? 14 : flat ? 6 : 26);

    // One big square.
    {
      const pitch = snap(Math.min((w - edge * 2) / SIDE, room / SIDE, 26));
      const s = snap(pitch * 0.72);
      const [x, y] = [snap((w - SIDE * pitch + pitch - s) / 2), snap(top + (room - SIDE * pitch + pitch - s) / 2)];
      block = dots.map(({ column, row }) => [x + column * pitch, y + row * pitch, s]);
    }
    const [heroX, heroY, heroSize] = block[hero];
    const [cx, cy] = [heroX + heroSize / 2, heroY + heroSize / 2];

    // One row for each kind, then the same rows split in two.
    const tags = stacked ? 36 : flat ? 24 : 34;
    const tall = (room - tags) / groups.length;
    // When rows are short, the count goes beside the name instead of under it.
    const squat = !stacked && !flat && tall < 40;
    kinds.toggleAttribute("data-squat", squat);
    const label = stacked ? 0 : flat ? 172 : squat ? 268 : clamp(w * 0.158, 182, 300);
    const above = stacked ? Math.min(19, tall * 0.48) : 0;
    const wide = w - edge * 2 - label;
    const deep = stacked ? tall - above - Math.min(7, tall * 0.16) : tall * 0.8;
    /** The biggest squares that fit, and how many lines of them a row takes. `across` is how long the row is then. */
    const lay = (across: (lines: number) => number, room: number) =>
      (stacked ? [2, 3, 4] : [2])
        .map((lines) => ({ lines, pitch: snap(Math.min(room / across(lines), deep / lines)) }))
        .reduce((best, next) => (next.pitch > best.pitch ? next : best));
    const rowTop = (group: number, lines: number, pitch: number) =>
      snap(top + tags + group * tall + above + (stacked ? 0 : (tall - lines * pitch) / 2));
    {
      const { lines, pitch } = lay((lines) => Math.ceil(LONGEST.row / lines), wide);
      const s = snap(pitch * 0.74);
      rows = dots.map(({ group, inRow }) => [
        snap(edge + label) + Math.floor(inRow / lines) * pitch,
        rowTop(group, lines, pitch) + (inRow % lines) * pitch,
        s,
      ]);
    }
    {
      const gap = stacked ? 18 : clamp(w * 0.045, 36, 90);
      const left = (lines: number) => Math.ceil(LONGEST.other / lines);
      const { lines, pitch } = lay((lines) => left(lines) + Math.ceil(LONGEST.network / lines), wide - gap);
      const s = snap(pitch * 0.74);
      const first = snap(edge + label);
      const second = snap(first + Math.max(left(lines) * pitch, stacked ? splitFigure.offsetWidth - 4 : 0) + gap);
      columns = dots.map(({ group, big, inColumn }) => [
        (big ? second : first) + Math.floor(inColumn / lines) * pitch,
        rowTop(group, lines, pitch) + (inColumn % lines) * pitch,
        s,
      ]);
      // On phones the names sit above the squares, so the line between the sides skips them.
      const breaks = groups.map((_, group): [number, number] => {
        const y = rowTop(group, lines, pitch);
        return [y - above, y - 3];
      });
      stage = {
        cx,
        cy,
        full: 2 * Math.max(cx, w - cx, cy, H - cy) + 12,
        seam: snap(second - gap / 2),
        breaks: stacked ? breaks : [],
      };
      const { offsetTop } = part.network;
      part.network.style.setProperty("--second", `${second - edge}px`);
      part.network.querySelectorAll<HTMLElement>(".heading").forEach((heading, i) => {
        heading.style.transform = `translate(${i ? second : first}px, ${top - offsetTop}px)`;
        heading.style.maxWidth = stacked ? `${i ? w - edge - second : second - first - 6}px` : "none";
      });
    }
    // The key stays put, except on phones, where the two headings need its place.
    const spot = stacked ? [w - edge - 77, part.network.offsetTop + splitFigure.offsetTop + 2] : [edge, top];
    const places = { "--x": edge, "--y": top, "--split-x": spot[0], "--split-y": spot[1] };
    for (const [name, value] of Object.entries(places)) key.style.setProperty(name, `${snap(value)}px`);
    names.forEach((name, group) => {
      name.style.transform = `translate(${edge}px, ${snap(top + tags + group * tall)}px)`;
      name.style.height = `${stacked ? above : tall}px`;
      name.style.width = stacked ? `${w - edge * 2}px` : `${label - 16}px`;
    });

    // The machine is filled with a grid that stays put, so a square a tenth as wide really has a hundredth as many.
    const step = Math.round((stacked ? 5 : 6) * dpr);
    pattern = { step, tile: Object.assign(document.createElement("canvas"), { width: step, height: step }) };
    const g = pattern.tile.getContext("2d")!;
    g.fillStyle = css(STEEL, 0.62);
    const speck = Math.max(1, Math.round(1.7 * dpr));
    g.fillRect(Math.round((step - speck) / 2), Math.round((step - speck) / 2), speck, speck);
    last.fill(NaN);
  }

  /** How big the machine is, in qubits. */
  function qubits(at: number) {
    for (const [i, { qubits, leaves }] of machines.entries()) {
      const next = machines[i + 1];
      if (next && at < next.arrives)
        return Math.exp(mix(Math.log(qubits), Math.log(next.qubits), ease(ramp(at, leaves, next.arrives))));
    }
    return SMALLEST.qubits;
  }

  /** Everything that depends on where the page is, except the drawing. */
  function update(at: number, isStill: boolean) {
    still = isStill;
    progress = at;
    for (const section of sections) {
      const [start, end] = parts[section.name];
      const on = at >= start && at < end;
      if (on === section.on) continue;
      section.on = on;
      section.el.toggleAttribute("data-on", on);
      if (on && section.name !== "machine") section.el.querySelectorAll(".figure").forEach((figure) => scramble(figure));
    }
    kinds.toggleAttribute("data-on", at >= 1.72 && at < 4);
    kinds.toggleAttribute("data-split", at >= 2.62);
    // Halfway through each shrink, the next estimate takes over.
    let now = 0;
    machines.forEach(({ arrives }, i) => {
      if (i && at >= mix(machines[i - 1].leaves, arrives, 0.45)) now = i;
    });
    if (now !== shownMachine) {
      shownMachine = now;
      captions.forEach((caption, i) => caption.toggleAttribute("data-on", i === now));
      scramble(find(".figure", part.machine), captions[now].dataset.size);
      for (const tick of ticks) {
        const year = Number(tick.dataset.at);
        tick.toggleAttribute("data-past", year <= machines[now].year);
        tick.toggleAttribute("data-found", machines.some((machine, i) => i <= now && machine.year === year));
      }
    }
    flicker();
  }

  /** Where one square is, how big it is, and what state it's in. */
  function pose(i: number, at: number): { rect: Rect; known: number; alpha: number; dark: number } {
    const dot = dots[i];
    const move = (a: Rect, b: Rect, t: number): Rect => {
      const e = ease(t);
      const bend = Math.sin(Math.PI * e) * dot.swirl * 0.16;
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      return [a[0] + dx * e - dy * bend, a[1] + dy * e + dx * bend, mix(a[2], b[2], e)];
    };
    const own = (a: number, b: number, delay: number) => ramp(ramp(at, a, b) * 1.5, delay * 0.5, delay * 0.5 + 1);
    if (at < 1.3) {
      const alpha = ramp(at, 0.08 + dot.luck * 0.14, 0.2 + dot.luck * 0.14);
      return { rect: move(from?.[i] ?? block[i], block[i], own(0.16, 0.95, dot.luck)), known: 0, alpha, dark: 0 };
    }
    if (at < 2.5) {
      const t = own(1.3, 2, dot.group / 10 + dot.luck * 0.2);
      return { rect: move(block[i], rows[i], t), known: ramp(t, 0.62, 0.95), alpha: 1, dark: 0 };
    }
    if (at < 6.7) {
      const t = own(2.5, 3.25, dot.group / 10 + dot.luck * 0.12);
      return { rect: move(rows[i], columns[i], t), known: 1, alpha: 1, dark: 0 };
    }
    const t = ramp(ramp(at, 6.8, 7.4), dot.away * 0.66, dot.away * 0.66 + 0.34);
    const [x, y, s] = block[i];
    const shrunk = s * mix(0.2, 1, ease(t));
    return {
      rect: [x + (s - shrunk) / 2, y + (s - shrunk) / 2, shrunk],
      known: 1,
      alpha: t,
      dark: ramp(ramp(at, 7.5, 8.05), dot.away * 0.7, dot.away * 0.7 + 0.3),
    };
  }

  function draw(g: CanvasRenderingContext2D, now: number) {
    if (progress <= 0.08) return void last.fill(NaN);
    const { w, H, dpr, bar } = view;
    const at = progress;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const { cx, cy, full, seam, breaks } = stage;
    const dive = ramp(at, 3.9, 4.6);

    if (at > 2.6 && dive < 0.4) {
      g.fillStyle = css(BONE, 0.2 * ramp(at, 2.7, 3.2) * (1 - dive / 0.4));
      const bottom = part.network.offsetTop + splitFigure.offsetTop + splitFigure.offsetHeight;
      let top = bar;
      for (const [start, end] of [...breaks, [bottom, bottom]]) {
        g.fillRect(seam, top, 1, start - top);
        top = end;
      }
    }

    const [hx, hy, hs] = columns[hero];
    const zoom = Math.exp(ease(dive) * Math.log(full / hs));
    const e = ease(ramp(dive, 0, 0.62));
    const [focusX, focusY] = [mix(hx + hs / 2, cx, e), mix(hy + hs / 2, cy, e)];
    if (at < 4.6 || at > 6.8) {
      for (let i = 0; i < dots.length; i++) {
        const { rect, known, alpha, dark } = pose(i, at);
        let [x, y, s] = rect;
        let shown = alpha;
        if (dive > 0 && at < 5) {
          // Streaks are for squares that move, not for the camera.
          last[i * 2] = NaN;
          if (i === hero) continue;
          [x, y, s] = [focusX + (x - hx - hs / 2) * zoom, focusY + (y - hy - hs / 2) * zoom, s * zoom];
          shown *= 1 - ramp(dive, 0.45, 0.85);
        }
        if (shown <= 0 || x > w || y > H || x + s < 0 || y + s < 0) {
          last[i * 2] = NaN;
          continue;
        }
        square(g, i, [x, y, s], shown, known, dark, now);
      }
    }
    if (at > 3.9 && at < 7) machine(g, at, now, dive < 1 ? { side: hs * zoom, x: focusX, y: focusY, dive } : null);

    // Shade for the header, wherever something passes behind it.
    const shade = g.createLinearGradient(0, bar * 0.5, 0, bar + 26);
    shade.addColorStop(0, css(NIGHT, 0.94));
    shade.addColorStop(1, css(NIGHT, 0));
    g.fillStyle = shade;
    g.fillRect(0, 0, w, bar + 26);
  }

  function square(g: CanvasRenderingContext2D, i: number, [x, y, s]: Rect, alpha: number, known: number, dark: number, now: number) {
    const { w, dpr } = view;
    const dot = dots[i];
    const [dx, dy] = [x - last[i * 2], y - last[i * 2 + 1]];
    [last[i * 2], last[i * 2 + 1]] = [x, y];
    const speed = Math.hypot(dx, dy);
    if (!still && speed > 1.5 && speed < 160) {
      // Moving fast, it leaves a streak.
      const reach = Math.min(3.2, 90 / speed);
      g.strokeStyle = css(known < 0.5 ? STEEL : dot.ready ? BONE : SIGNAL, 0.2 * alpha * Math.min(1, speed / 9));
      g.lineWidth = s * 0.5;
      g.beginPath();
      g.moveTo(x + s / 2, y + s / 2);
      g.lineTo(x + s / 2 - dx * reach, y + s / 2 - dy * reach);
      g.stroke();
    }
    // Brightness doesn't mean anything here, so they all look alike, except for a soft light that passes over them.
    const beam = (x + y * 0.5) / w - ((now * 0.17) % 1.9) + 0.3;
    const life = still ? 1 : 0.88 + 0.12 * Math.exp(-((beam / 0.13) ** 2));
    const line = Math.max(1, Math.round(Math.min(1.5, s * 0.16) * dpr)) / dpr;
    const outline = (tone: Color, a: number) => {
      g.strokeStyle = css(tone, a);
      g.lineWidth = line;
      g.strokeRect(x + line / 2, y + line / 2, s - line, s - line);
    };
    if (known < 1) {
      g.fillStyle = css(STEEL, 0.66 * alpha * (1 - known) * life);
      g.fillRect(x, y, s, s);
    }
    if (known > 0 && dark < 1) {
      const a = alpha * known * (1 - dark);
      if (dot.ready) {
        g.fillStyle = css(blend(BONE, SIGNAL, Math.min(1, dark * 2.4)), a * life);
        g.fillRect(x, y, s, s);
      } else outline(SIGNAL, a);
    }
    if (dark > 0) outline(STEEL, alpha * dark * (still ? 0.42 : 0.32 + 2.4 * (life - 0.88)));
  }

  /** A square drawn to scale: a billion qubits fills the screen. `entering` is the square the camera is on its way into. */
  function machine(
    g: CanvasRenderingContext2D,
    at: number,
    now: number,
    entering: { side: number; x: number; y: number; dive: number } | null,
  ) {
    const { dpr, stacked, edge, bar } = view;
    const { cx, cy, full } = stage;
    const scale = (n: number) => full * Math.sqrt(n / machines[0].qubits);
    const { side, x: mx, y: my, dive } = entering ?? { side: scale(qubits(at)), x: cx, y: cy, dive: 1 };
    const leaving = 1 - ramp(at, 6.8, 6.94);
    const speck = ramp(at, 6.12, 6.3);
    /** From the middle to the edges of the 2025 square, and of the 2019 square around it. */
    const [inner, outer] = [scale(machines[2].qubits) / 2, scale(machines[1].qubits) / 2];
    /** From the middle to the labels beside the 2025 square. */
    const beside = inner + (stacked ? 12 : 16);

    // What it used to take.
    g.font = `12px ${view.mono}`;
    g.textBaseline = "alphabetic";
    machines.forEach(({ qubits, year, leaves }, i) => {
      const shown = ramp(at, leaves, leaves + 0.12) * leaving;
      if (!i || i === machines.length - 1 || shown <= 0) return;
      const s = scale(qubits);
      g.strokeStyle = css(STEEL, 0.6 * shown);
      g.lineWidth = 1;
      g.strokeRect(Math.round(cx - s / 2) + 0.5, Math.round(cy - s / 2) + 0.5, Math.round(s), Math.round(s));
      g.fillStyle = css(STEEL, 0.95 * shown);
      g.fillText(String(year), cx - s / 2, cy - s / 2 - 7);
    });
    // The first one was bigger than this, so its edges are off the screen.
    const gone = ramp(at, 4.98, 5.14) * leaving;
    if (gone > 0) {
      g.fillStyle = css(STEEL, 0.95 * gone);
      g.fillText("2012, bigger than this screen", edge, bar + (stacked ? 20 : 26));
    }

    const filled = (entering ? ramp(dive, 0.35, 0.95) : 1) * (1 - speck);
    if (filled > 0 && side > 4) {
      const { step, tile } = pattern;
      g.save();
      g.setTransform(1, 0, 0, 1, Math.round(mx * dpr), Math.round(my * dpr));
      const half = (Math.min(side, full) / 2) * dpr;
      g.globalAlpha = filled;
      g.fillStyle = g.createPattern(tile, "repeat")!;
      g.fillRect(-half, -half, half * 2, half * 2);
      // Some of them flicker, so it looks like it's working.
      const cells = (half * 2) / step;
      const count = still ? 0 : Math.min(520, cells * cells * 0.012);
      const lit = Math.max(2, Math.round(2.6 * dpr));
      const inset = Math.round((step - lit) / 2);
      g.fillStyle = css(BONE, 0.9);
      for (let i = 0; i < count; i++) {
        const beat = Math.floor(now * 5 + luck(i, 7) * 9);
        const [a, b] = [Math.floor((luck(i, beat) - 0.5) * cells), Math.floor((luck(beat, i + 9000) - 0.5) * cells)];
        g.fillRect(a * step + inset, b * step + inset, lit, lit);
      }
      g.restore();
    }
    if (at < 6.8) {
      g.strokeStyle = css(entering ? blend(SIGNAL, BONE, ramp(dive, 0.4, 0.9)) : blend(BONE, SIGNAL, speck), 0.95);
      g.lineWidth = entering ? mix(1.5, 2, dive) : 1.5;
      g.strokeRect(mx - side / 2, my - side / 2, side, side);
      g.fillStyle = css(SIGNAL, speck);
      if (speck > 0) g.fillRect(mx - side / 2, my - side / 2, side, side);
    }

    /** A line from the middle to a label beside it, or to one below. */
    const point = (label: string, start: number, end: number, tone: Color, a: number, below = false) => {
      if (a <= 0) return;
      const stop = end - Math.sign(end) * 5;
      g.strokeStyle = g.fillStyle = css(tone, a);
      g.lineWidth = 1;
      g.beginPath();
      if (below) {
        g.moveTo(Math.round(cx) + 0.5, cy + start);
        g.lineTo(Math.round(cx) + 0.5, cy + stop);
      } else {
        g.moveTo(cx + start, Math.round(cy) + 0.5);
        g.lineTo(cx + stop, Math.round(cy) + 0.5);
      }
      g.stroke();
      g.textAlign = below ? "center" : end < 0 ? "right" : "left";
      g.fillText(label, below ? cx : cx + end, cy + (below ? end + 8 : 4));
      g.textAlign = "left";
    };
    // On small screens these would cross the edge of the 2019 square, so one goes outside it and the other goes below.
    const fits = (label: string) => beside + g.measureText(label).width + 6 < outer;
    point("2026", side / 2 + 3, fits("2026") ? beside : outer + 8, SIGNAL, speck * leaving);
    // How far anyone has got.
    const built = ramp(at, 6.34, 6.46) * leaving;
    const s = scale(BUILT);
    g.fillStyle = css(BONE, built);
    if (built > 0) g.fillRect(cx - s / 2, cy - s / 2, s, s);
    if (fits("so far")) point("so far", -s / 2, -beside, BONE, built);
    else point("so far", s / 2, inner + 9, BONE, built, true);
  }

  return {
    measure,
    update,
    draw,
    /** Where on the screen each square starts, once that's known. */
    get from() {
      return from;
    },
    set from(points: Rect[] | null) {
      from = points;
    },
  };
}
