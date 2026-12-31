// Where everything goes at the third stop. It's laid out from the bottom up, and what the stops share moves there.
import { clamp } from "../frame";
import { write1000 } from "./dayWords";
import { crowdFits, viewport, type Box, type Room } from "./journey";
import { blockOf, leastHigh, pitchOf, SPARE, tailOf, type createBlock, type createPile } from "./piles";

/**
 * What it does without when there's little room, in the order it goes: high piles, the clock, the map, the next person's dots, any dots,
 * and the note.
 */
const less = ["", "high", "high clock", "high clock map", "high clock map block", "high clock map block piles", "high clock map block piles note"];

type Parts = {
  pane: HTMLElement;
  note: HTMLElement;
  /** The clock, and what's going on then. */
  line: HTMLElement;
  choices: HTMLElement;
  /** What the numbers mean, for all three plans. Only on a phone held upright. */
  keys: HTMLElement;
  /** The headings and the switches. */
  other: HTMLElement;
  rest: HTMLElement;
  plans: { plan: HTMLElement }[];
};
type Dots = { piles: ReturnType<typeof createPile>[]; blocks: ReturnType<typeof createBlock>[] };

const inside = (item: Element) => {
  const range = document.createRange();
  range.selectNodeContents(item);
  return range.getBoundingClientRect();
};
const all = (item: Element, what: string) => [...item.querySelectorAll<HTMLElement>(what)];

/** Lays it out, and returns the room that leaves for the map. The words start under `roof`, and there are `count` days. */
export function layDays(parts: Parts, { roof, count, piles, blocks }: { roof: number; count: number } & Dots): Room {
  const { pane, note, line, choices, keys, other, rest, plans } = parts;
  const header = [...document.querySelectorAll("header.bar a")].map(inside);
  const [heads, switches] = [...other.children] as HTMLElement[];
  const set = (to: HTMLElement, name: string, value: number) => to.style.setProperty(name, `${Math.round(value)}px`);
  // The pane stays as high when a phone's toolbars slide in and out, and the window doesn't.
  const [tall, wide] = [pane.clientHeight, window.innerWidth];
  const density = window.devicePixelRatio || 1;
  // On a phone held upright, each plan is a row and the note moves with the clock.
  const rows = getComputedStyle(keys).display !== "none";
  const moves = getComputedStyle(note).position === "static";
  const width = plans[0].plan.clientWidth;
  const share = (part: number, least: number, most: number) => clamp(tall * part, least, most);

  const place = () => {
    const without = (what: string) => pane.dataset.less!.includes(what);
    const bare = without("piles");
    const gap = rows
      ? { foot: share(0.006, 2, 10), pile: share(0.004, 1, 6), plan: share(0.004, 1, 10), line: share(0.008, 3, 12), else: share(0.011, 5, 20) }
      : { foot: share(0.02, 3, 22), pile: share(0.014, 3, 18), plan: 0, line: share(0.015, 3, 16), else: share(0.027, 7, 30) };
    let high = Math.round(bare ? 0 : without("high") ? 18 : rows ? share(0.056, 30, 62) : clamp(tall * 0.17 - 40, 24, 150));

    // The second number moves over, so both of them have room for what they mean, and the next person's dots fit beside it.
    const [first, next] = all(plans[0].plan, "dd");
    const number = Math.ceil(parseFloat(getComputedStyle(first).fontSize) * 2.3) + 8;
    const second = Math.round(width * (rows ? 0.45 : without("block") ? 0.48 : 0.42));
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
    const pile = rows ? { left: number, width: width - number } : { left: 0, width };
    const block = { width: width - second - number, top: 0, height: 0 };
    /** Where the pile starts, if it's beside the numbers. */
    const start3 = name + gap.pile;
    // On a phone the planned time is beside its stack, and under the number. A line of text is a bit higher than its letters.
    const planned = all(plans[0].plan, ".decide-scale span")[0];
    if (rows && high) high = Math.max(high, Math.ceil(base - 0.2 * first.offsetHeight - start3 + 1.07 * planned.offsetHeight - 1));
    if (high) high = Math.max(high, leastHigh(count, pile.width, density));
    const pitch = () => pitchOf(count, { width: pile.width, height: high }, density);
    let under = 0;
    for (let i = 0; high && i < 3; i++) {
      block.height = without("block") ? 0 : blockOf(count, block.width, pitch()).rows * pitch();
      block.top = Math.max(rows ? start3 : name + 1, base - first.offsetHeight / 2 - block.height / 2);
      // On a phone both of them are over the days that take longer, and those can be a few dots high.
      if (rows) under = Math.max(base, block.top + block.height) - start3 + 2;
      high = Math.max(high, Math.ceil(under + tailOf(count, { width: pile.width, height: high }, density)));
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
    /** Where the clock and the note are over a heading that starts this far down. */
    const over = (down: number) => {
      const time = start + heads.offsetTop + down - (without("clock") ? 0 : gap.line + line.offsetHeight);
      return { time, noted: time - (moves ? note.offsetHeight + parseFloat(getComputedStyle(note).marginBottom) : 0) };
    };
    const columns = [...all(other, "h2, button"), ...all(choices, ".decide-pick, dd"), ...all(rows ? keys : choices, ".decide-days"), rest];
    const narrow = columns.some((item) => item.scrollWidth > item.clientWidth + 1);
    // The header can get taller than its bar, too, and then the note has no place.
    const header3 = Math.max(...header.map(({ bottom }) => bottom));
    const noted = moves || without("note") || note.offsetTop >= header3 - 1;
    const least = moves || !without("note") ? roof : header3;
    const fits = !narrow && noted && over(0).noted >= least - 1;
    return { gap, high, under, axis, pile, block, pitch: high && pitch(), above, labels, end, floor, start, over, without, fits };
  };
  /** Where the line next to the clock ends when it has counted everyone. */
  const counted = () => {
    const [tally] = all(line, ".decide-tally");
    const counts = all(tally, "[data-tally]");
    const before = counts.map(({ textContent }) => textContent);
    for (const one of counts) one.textContent = write1000(count);
    const { right } = inside(tally);
    counts.forEach((one, i) => (one.textContent = before[i]));
    return right;
  };
  type Placed = ReturnType<typeof place>;
  const room = ({ floor, start, over, without }: Placed): Room => {
    // The map stays this far away from words. Everything but the header and the note goes on to the end of the screen, however high that is.
    const near = ({ left, top, right, bottom }: DOMRect): Box => [left - 14, top - 4, right + 14, bottom + 6];
    const from = (top: number, right: number): Box => [0, top - 6, right + 24, Infinity];
    const words = header.map(near);
    if (rows) words.push(from(over(0).noted, wide));
    else {
      words.push(from(start + heads.offsetTop, inside(heads).right), from(start + switches.offsetTop, inside(switches).right));
      if (!without("clock")) words.push(from(over(0).time, counted()));
    }
    if (!moves) {
      const { left, right } = inside(note);
      words.push([left - 14, note.offsetTop - 4, right + 14, note.offsetTop + note.offsetHeight + 6]);
    }
    // Without room for the map, none of it can be over the choices.
    return { top: over(0).time, right: wide, floor: without("map") ? 0 : floor, crowd: { count, words } };
  };

  let placed!: Placed;
  for (const what of less) {
    pane.dataset.less = what;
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

  const { gap, high, under, axis, pile, block, pitch, above, labels, end, floor, start, over } = placed;
  const now = over(all(heads, "[data-on]")[0]?.offsetTop ?? 0);
  set(pane, "--rest", end - rest.offsetHeight);
  set(pane, "--else", start);
  set(pane, "--up", floor - choices.offsetTop);
  set(pane, "--pile", high);
  set(pane, "--pile-left", pile.left);
  set(pane, "--under", under);
  set(pane, "--block-left", width - block.width - pile.left);
  set(pane, "--block-top", block.top);
  set(pane, "--third", now.time - line.offsetTop);
  set(pane, "--noted", now.noted - note.offsetTop);
  let [was, goal] = [keys.offsetHeight, labels];
  plans.forEach(({ plan }, i) => {
    set(plan, "--slide", rows ? goal - was : 0);
    set(plan, "--above", above[i]);
    set(plan, "--tall", above[i] + high + (rows ? gap.plan : axis));
    was += plan.offsetHeight;
    goal += above[i] + high + gap.plan;
    if (!high) return;
    piles[i].resize(count, { width: pile.width, height: high, spare: SPARE }, density);
    plan.style.setProperty("--start", `${piles[i].start().toFixed(1)}px`);
    blocks[i].resize(count, block.width, pitch, density);
  });
  return room(placed);
}
