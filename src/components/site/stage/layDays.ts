// Where everything goes at the third stop. It's laid out from the bottom up, and what the stops share moves there.
import { decision } from "@/content/medevac";
import { clamp } from "../frame";
import { limits, sliders as delays } from "./days";
import { write1000 } from "./dayWords";
import { crowdFits, viewport, type Box, type Room } from "./journey";
import { across, blockOf, leastHigh, pitchOf, SCALE, SPARE, tailOf, type createBlock, type createPile } from "./piles";
import { costs, write } from "./plans";

/**
 * What it does without when there's little room, in the order it goes. `high` is high piles. The clock and the counter say what orange
 * means, so they stay longer than the map. On a phone held upright the note goes before that, because the small print ends with it then.
 * On one held sideways the clock is next to the note, or takes its place.
 */
const less = {
  upright: ["high", "note", "map", "clock", "block", "piles", "print"],
  sideways: ["high", "map", "block", "piles", "note", "clock", "print"],
  wide: ["high", "map", "clock", "block", "piles", "note", "print"],
};
const SIDEWAYS = "(min-aspect-ratio: 4/5) and (max-height: 500px)";
/** How far the clock is from the note there, in pixels. */
const BESIDE = 26;
/** How far a number is from its dots, and how wide the next person's dots have to be at least. In pixels. */
const [GAP, LEAST] = [13, 30];

type Parts = {
  pane: HTMLElement;
  note: HTMLElement;
  /** The clock, and what's going on then. */
  line: HTMLElement;
  choices: HTMLElement;
  /** What the numbers mean, for all three plans. Only on a phone held upright. */
  keys: HTMLElement;
  /** The headings and the sliders. */
  other: HTMLElement;
  rest: HTMLElement;
  plans: { plan: HTMLElement }[];
};
type Dots = { piles: ReturnType<typeof createPile>[]; blocks: ReturnType<typeof createBlock>[] };

/** Where the words of something are, without the space around them. */
export const inside = (item: Element) => {
  const range = document.createRange();
  range.selectNodeContents(item);
  return range.getBoundingClientRect();
};
/** Whether a word sticks out of its column. The arrow of a choice moves over while the mouse is on it, and that doesn't count. */
export const sticksOut = (column: Element) => {
  const arrow = column.querySelector(".arrow");
  const moved = arrow ? new DOMMatrix(getComputedStyle(arrow).transform).e : 0;
  return column.scrollWidth > column.clientWidth + 1 + moved;
};
const all = (item: Element, what: string) => [...item.querySelectorAll<HTMLElement>(what)];

/** Lays it out, and returns the room that leaves for the map. The words start under `roof`, and there are `count` days. */
export function layDays(parts: Parts, { roof, count, piles, blocks }: { roof: number; count: number } & Dots): Room {
  const { pane, note, line, choices, keys, other, rest, plans } = parts;
  const header = [...document.querySelectorAll("header.bar a")].map(inside);
  const [heads, sliders] = [...other.children] as HTMLElement[];
  const set = (to: HTMLElement, name: string, value: number) => to.style.setProperty(name, `${Math.round(value)}px`);
  // The pane stays as high when a phone's toolbars slide in and out, and the window doesn't.
  const [tall, wide] = [pane.clientHeight, window.innerWidth];
  const density = window.devicePixelRatio || 1;
  // On a phone held upright, each plan is a row and the note moves with the clock.
  const rows = getComputedStyle(keys).display !== "none";
  const moves = getComputedStyle(note).position === "static";
  const kind = moves ? "upright" : window.matchMedia(SIDEWAYS).matches ? "sideways" : "wide";
  const width = plans[0].plan.clientWidth;
  const share = (part: number, least: number, most: number) => clamp(tall * part, least, most);

  const [which, clock] = all(line, ".decide-after:not([data-short]), .decide-clock");
  const [tally] = all(line, ".decide-tally");
  /** Measures the line with the clock when it says the most: after this many hours, with every day counted, and with the longest plan. */
  const longest = (measure: () => number) => {
    const items = [clock, ...all(tally, "[data-tally]"), which];
    const before = items.map(({ textContent }) => textContent);
    clock.textContent = write(599);
    for (const item of items.slice(1, -1)) item.textContent = write1000(count);
    const sizes = Object.values(decision.days.after).map((text) => {
      which.textContent = text;
      return measure();
    });
    items.forEach((item, i) => (item.textContent = before[i]));
    return Math.max(...sizes);
  };
  const counted = () => longest(() => Math.max(inside(clock).right, inside(tally).right) - line.getBoundingClientRect().left);
  pane.style.removeProperty("--clock");
  const place = () => {
    const without = (what: string) => pane.dataset.less!.split(" ").includes(what);
    const bare = without("piles");
    const gap = rows
      ? { foot: share(0.006, 2, 10), pile: share(0.004, 1, 6), plan: share(0.004, 1, 10), line: share(0.008, 3, 12), else: share(0.011, 5, 20) }
      : { foot: share(0.02, 3, 22), pile: share(0.014, 3, 18), plan: 0, line: share(0.015, 3, 16), else: share(0.027, 7, 30) };
    let high = Math.round(bare ? 0 : without("high") ? 18 : rows ? share(0.056, 30, 62) : clamp(tall * 0.17 - 40, 24, 150));

    // The second number moves over, so both of them have room for what they mean, and the next person's dots fit beside it.
    const [first, next] = all(plans[0].plan, "dd");
    const number = Math.ceil(parseFloat(getComputedStyle(first).fontSize) * 2.3) + GAP;
    const pile = rows ? { left: number, width: width - number } : { left: 0, width };
    // On a phone it's after the limit, so a high stack of days in time doesn't run into it.
    const second = Math.round(rows ? pile.left + across(limits.patient) * pile.width + 12 : width * (without("block") ? 0.48 : 0.42));
    set(pane, "--two", second);
    set(pane, "--beside", second - next.offsetLeft);
    set(pane, "--wide", width - second);
    let labels = 0;
    if (rows) {
      labels = Math.ceil(Math.max(...all(keys, ".decide-days").map((label) => inside(label).height))) + share(0.006, 3, 8);
      set(pane, "--labels", labels);
    }

    /** How far down some words of each plan end. */
    const ends = (what: string) =>
      plans.map(({ plan }) => Math.max(...all(plan, what).map((item) => item.getBoundingClientRect().bottom)) - plan.getBoundingClientRect().top);
    const [name] = ends(".decide-pick");
    const [base] = ends("dd");
    const block = { width: width - second - number, top: 0, height: 0 };
    /** Where the pile starts, if it's beside the numbers. */
    const start3 = name + gap.pile;
    // Digits end a bit higher than their line.
    const digits = base - 0.2 * first.offsetHeight;
    // On a phone the planned time is beside its stack, and under the number. A line of text is a bit higher than its letters.
    const planned = all(plans[0].plan, ".decide-scale span")[0];
    if (rows && high) high = Math.max(high, Math.ceil(digits - start3 + 1.07 * planned.offsetHeight - 1));
    if (high) high = Math.max(high, leastHigh(count, pile.width, density));
    /** Waiting takes the longest, so its days get under the second number first. By then they're at least this much later than planned. */
    const { step } = delays.repair;
    const reach = SCALE.from + ((second - pile.left) / pile.width) * (SCALE.to - SCALE.from) - costs("wait").hospital;
    const late = Math.ceil(reach / step + 0.01) * step;
    let [under, pitch] = [rows ? digits + 2 - start3 : 0, 0];
    for (let i = 0; high && i < 3; i++) {
      pitch = pitchOf(count, { width: pile.width, height: high }, density, rows ? { minutes: late, height: high - under } : undefined);
      block.height = without("block") ? 0 : blockOf(count, block.width, pitch).rows * pitch;
      block.top = Math.max(rows ? start3 : name + 1, base - first.offsetHeight / 2 - block.height / 2);
      if (!rows) break;
      // On a phone both of them are over the days that take longer, and those can be a few dots high.
      under = Math.max(digits, block.top + block.height) + 2 - start3;
      high = Math.max(high, Math.ceil(under + tailOf(count, late, pile.width, pitch)));
    }
    // On a coarse screen the dots are higher than the number, so what it means moves down.
    set(pane, "--more-line", rows ? 0 : Math.ceil(Math.max(0, block.top + block.height + 2 - base)));
    const above = (rows ? ends(high ? ".decide-pick" : "dd") : ends("dd, .decide-days")).map((end) => Math.round(end + (high ? gap.pile : 0)));
    if (!rows) above.fill(Math.max(...above));
    block.top -= above[0];

    const end = pane.clientHeight - parseFloat(getComputedStyle(pane).paddingBottom);
    // On a phone the hours are only under the last pile, because all three share them.
    const axis = bare ? 0 : all(plans[2].plan, ".decide-scale")[0].offsetHeight;
    const high3 = rows ? above.reduce((sum, a) => sum + a + high + gap.plan, labels - gap.plan) + axis : above[0] + high + axis;
    const floor = end - rest.offsetHeight - gap.foot - high3;
    const start = floor - gap.else - other.offsetHeight;
    /** Where the words start, and how far down the clock and the note are. */
    const head = start + heads.offsetTop;
    const over = head - (without("clock") ? 0 : gap.line + line.offsetHeight);
    const time = kind === "sideways" ? note.offsetTop + (note.offsetHeight - line.offsetHeight) / 2 : over;
    const noted = Math.min(head, time) - (moves && !without("note") ? note.offsetHeight + parseFloat(getComputedStyle(note).marginBottom) : 0);
    /** On a phone held sideways the clock stays up there, next to the note. This is where it starts. */
    const up = kind === "sideways" && !without("clock");
    const beside = without("note") ? 0 : inside(note).right + BESIDE - line.offsetLeft;
    const columns = [...all(other, "h2, .decide-delay"), ...all(choices, ".decide-pick"), ...all(rows ? keys : choices, ".decide-days"), rest];
    // Both numbers have a percentage here, and the hours that are in there at the other stops are longer.
    const tight = number > second || (without("block") ? second + number - GAP > width : block.width < LEAST);
    const cut = up && beside + counted() > wide - 2 * line.offsetLeft + 1;
    const narrow = tight || cut || columns.some(sticksOut);
    // The header can get taller than its bar, too, and then the note has no place. On a phone held sideways the clock is up there as well.
    const header3 = Math.max(...header.map(({ bottom }) => bottom));
    const clear = (moves || without("note") || note.offsetTop >= header3 - 1) && (!up || time >= header3 - 1);
    const least = moves || !without("note") ? roof : header3;
    const fits = !narrow && clear && (kind === "sideways" ? head : noted) >= least - 1 && (!up || head >= time + line.offsetHeight - 1);
    return { gap, high, under, axis, pile, block, pitch, above, labels, end, floor, start, head, time, noted, beside, without, fits };
  };
  type Placed = ReturnType<typeof place>;
  const room = ({ floor, start, head, time, noted, beside, without }: Placed): Room => {
    // The map stays this far away from words. Everything but the header and the note goes on to the end of the screen, however high that is.
    const near = ({ left, top, right, bottom }: DOMRect): Box => [left - 14, top - 4, right + 14, bottom + 6];
    const from = (top: number, right: number): Box => [0, top - 6, right + 24, Infinity];
    const words = header.map(near);
    if (rows) words.push(from(noted, wide));
    else {
      words.push(from(head, inside(heads).right), from(start + sliders.offsetTop, inside(sliders).right));
      if (kind === "wide" && !without("clock")) words.push(from(time, line.offsetLeft + counted()));
    }
    if (!moves) {
      const { left, right } = inside(note);
      const end = kind === "sideways" ? left + beside + counted() : right;
      words.push([left - 14, note.offsetTop - 4, end + 14, note.offsetTop + note.offsetHeight + 6]);
    }
    // Without room for the map, none of it can be over the choices.
    return { top: time, right: wide, floor: without("map") ? 0 : floor, crowd: { count, words } };
  };

  let placed!: Placed;
  const goes = less[kind];
  for (let i = 0; i <= goes.length; i++) {
    pane.dataset.less = goes.slice(0, i).join(" ");
    const size = (fit: number) => {
      pane.style.setProperty("--fit-days", String(fit));
      return (placed = place());
    };
    // Larger text gets as large as there's room for.
    if (!size(1).fits && size(0).fits) {
      let most = 0;
      for (let step = 0.5; step > 0.02; step /= 2) if (size(most + step).fits) most += step;
      size(most);
    }
    if (placed.fits && (placed.without("map") || crowdFits(viewport(wide, tall), room(placed)))) break;
  }

  const { gap, high, under, axis, pile, block, pitch, above, labels, end, floor, start, time, noted, beside } = placed;
  set(pane, "--rest", end - rest.offsetHeight);
  set(pane, "--else", start);
  set(pane, "--up", floor - choices.offsetTop);
  set(pane, "--pile", high);
  set(pane, "--pile-left", pile.left);
  set(pane, "--under", under);
  set(pane, "--block-left", width - block.width - pile.left);
  set(pane, "--block-top", block.top);
  set(pane, "--third", time - line.offsetTop);
  set(pane, "--third-left", kind === "sideways" ? beside : 0);
  pane.style.setProperty("--clock", `${longest(() => inside(clock).width).toFixed(1)}px`);
  set(pane, "--tally", tally.offsetLeft);
  set(pane, "--noted", noted - note.offsetTop);
  let [was, goal] = [keys.offsetHeight, labels];
  plans.forEach(({ plan }, i) => {
    set(plan, "--slide", rows ? goal - was : 0);
    set(plan, "--above", above[i]);
    set(plan, "--tall", above[i] + high + (rows ? gap.plan : axis));
    was += plan.offsetHeight;
    goal += above[i] + high + gap.plan;
    if (!high) return;
    piles[i].resize({ width: pile.width, height: high, spare: SPARE, pitch }, density);
    plan.style.setProperty("--start", `${piles[i].start().toFixed(1)}px`);
    blocks[i].resize(count, block.width, pitch, density);
  });
  return room(placed);
}
