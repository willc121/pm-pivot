import { clamp } from "../frame";
import { luck } from "../harvest/math";

type Size = { wide: number; tall: number };
/**
 * A note with a title to show, and how big that is. It has a place around its dot for when the view holds still, one it's in
 * now, and how far from the dot it is on its way there.
 */
export type Name = Size & { el: HTMLElement; dot: number; seat: number; side: number; x: number; y: number };
export type Box = [left: number, top: number, right: number, bottom: number];
/** Where a dot is on the screen, and how big. */
export type Spot = [x: number, y: number, radius: number];

/** Room between two titles, in pixels. */
const APART = 12;
/** Dots move a little, so a title that has a place keeps it until another one comes this much closer. */
const GIVE = 4;
/** Before it leaves one out, it starts over this many times, and tries this many ways each time. */
const STARTS = 16;
const TRIES = 80;
/** On a screen too small for all of them it settles sooner, or it would hold up a slow phone. */
const SETTLES = 4;
/** How many ways to fit them it compares. */
const GOOD = 5;

export const meet = (a: Box, b: Box, apart = 0) =>
  a[0] < b[2] + apart && a[2] > b[0] - apart && a[1] < b[3] + apart && a[3] > b[1] - apart;

/** Every place a title can go around its dot, and how good it is. 0 is best. The second round is a little further out. */
const PLACES = [6, 14].flatMap((gap, round) => [
  // Beside it: level with the dot, or a little higher or lower.
  ...[0.5, 0.2, 0.8, -0.15, 1.15].flatMap((up, i) =>
    [1, -1].map((way) => ({ gap, way, up, back: -1, cost: round * 8 + [0, 2, 2, 5, 5][i] + (way < 0 ? 1 : 0) })),
  ),
  // Below or above it: in the middle, or further to one side.
  ...[0.5, 0.35, 0.65, 0.2, 0.8, 0.04, 0.96].flatMap((back, i) =>
    [1, -1].map((way) => ({ gap: gap - 2, way, up: -1, back, cost: round * 8 + [4, 6, 6, 8, 8, 10, 10][i] + (way < 0 ? 1 : 0) })),
  ),
]);
export function sidesOf({ wide, tall }: Size, [x, y, r]: Spot): Box[] {
  return PLACES.map(({ gap, way, up, back }) => {
    const left = back < 0 ? (way > 0 ? x + r + gap : x - r - gap - wide) : x - wide * back;
    const top = back < 0 ? y - tall * up : way > 0 ? y + r + gap : y - r - gap - tall;
    return [left, top, left + wide, top + tall];
  });
}

/** How many bits are on in a number. */
function bitsIn(x: number) {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

/** How far a box is from the edge of a dot. */
const between = (box: Box, [x, y, r]: Spot) =>
  Math.hypot(Math.max(box[0] - x, x - box[2], 0), Math.max(box[1] - y, y - box[3], 0)) - r;

/**
 * Finds places for all of the titles at once, for a view that holds still: as many as fit, each where it's clear which dot it
 * belongs to. Where one goes can leave no room for another, so it looks for room for all of them first, and then for better
 * places. Returns the place each one gets, or -1 for the ones that don't fit.
 */
export function seat(names: Size[], spots: Spot[], clear: (box: Box) => boolean) {
  const all = names.flatMap((name, i) =>
    sidesOf(name, spots[i]).flatMap((box, side) => {
      if (!clear(box)) return [];
      // It looks like it belongs to whichever dot is closest to it.
      const own = between(box, spots[i]);
      const doubt = spots.reduce((sum, spot, other) => sum + (other === i ? 0 : clamp((own + 10 - between(box, spot)) / 8)), 0);
      return [{ i, side, box, cost: PLACES[side].cost + 50 * doubt }];
    }),
  );
  const total = all.length;
  const clash = new Uint8Array(total * total);
  // Counting what's left is most of the work, so every place is a bit, and all of a title's fit in two numbers. `free` has the
  // places that are still free, and `leaves` has what's left of the others' once somebody takes a place.
  const free = new Int32Array(names.length * 2);
  const leaves = all.map(() => new Int32Array(names.length * 2).fill(-1));
  const at = all.map(({ i, side }) => i * 2 + (side >> 5));
  const bit = all.map(({ side }) => 1 << side % 32);
  for (let a = 0; a < total; a++) {
    free[at[a]] |= bit[a];
    for (let b = 0; b < a; b++) {
      if (all[a].i === all[b].i || !meet(all[a].box, all[b].box, APART)) continue;
      clash[a * total + b] = clash[b * total + a] = 1;
      leaves[a][at[b]] &= ~bit[b];
      leaves[b][at[a]] &= ~bit[a];
    }
  }
  const its = names.map((_, i) => all.flatMap((place, a) => (place.i === i ? [a] : [])));
  const costOf = (a: number) => (a < 0 ? 1000 : all[a].cost);

  let [tries, start] = [0, 0];
  /** Gives the title with the fewest places left the one that takes the least from the others, and goes on with the rest. */
  const fill = (left: Int32Array, open: number[], out: number): number[] | null => {
    if (!open.length) return names.map(() => -1);
    const counts = open.map((i) => bitsIn(left[i * 2]) + bitsIn(left[i * 2 + 1]));
    if (++tries > TRIES || counts.filter((count) => !count).length > out) return null;
    const next = open[counts.indexOf(Math.min(...counts))];
    const rest = open.filter((i) => i !== next);
    const ways: { a: number; takes: number }[] = [];
    for (const a of its[next]) {
      if (!(left[at[a]] & bit[a])) continue;
      let takes = 0;
      for (const i of rest) takes += 1 / (bitsIn(left[i * 2] & leaves[a][i * 2]) + bitsIn(left[i * 2 + 1] & leaves[a][i * 2 + 1]) + 0.05);
      // One early choice can spoil the rest, so every start makes slightly different ones.
      ways.push({ a, takes: takes * (1 + 0.35 * start * luck(start, a)) });
    }
    for (const { a } of ways.sort((one, other) => one.takes - other.takes)) {
      const found = fill(left.map((some, k) => some & leaves[a][k]), rest, out);
      if (found) return Object.assign(found, { [next]: a });
    }
    return out ? fill(left, rest, out - 1) : null;
  };

  /** Moves one title to a better place, and up to two others out of its way, for as long as that helps. */
  const polish = (at: number[]) => {
    for (let better = true; better; ) {
      better = false;
      for (let i = 0; i < names.length; i++)
        for (const a of its[i]) {
          let gain = costOf(at[i]) - costOf(a);
          if (gain <= 0) continue;
          const others = at.flatMap((b, j) => (j !== i && b >= 0 && clash[a * total + b] ? [j] : []));
          if (others.length > 2) continue;
          const next = [...at];
          next[i] = a;
          for (const j of others) next[j] = -1;
          for (const j of others) {
            let to = -1;
            for (const b of its[j]) if (costOf(b) < costOf(to) && !next.some((c) => c >= 0 && clash[b * total + c])) to = b;
            gain += costOf(at[j]) - costOf(to);
            next[j] = to;
          }
          if (gain < 0.01) continue;
          next.forEach((b, j) => (at[j] = b));
          better = true;
        }
    }
    return at;
  };

  let [best, least]: [number[], number] = [names.map(() => -1), Infinity];
  for (let out = 0, found = 0; !found; out++)
    for (start = 0; start < (out ? SETTLES : STARTS) && found < GOOD; start++) {
      tries = 0;
      const filled = fill(free, [...names.keys()], out);
      if (!filled) continue;
      found++;
      polish(filled);
      const cost = filled.reduce((sum, a) => sum + costOf(a), 0);
      if (cost < least) [best, least] = [filled, cost];
    }
  return best.map((a) => (a < 0 ? -1 : all[a].side));
}

/**
 * Gives each title its own place whenever that's free, and otherwise leaves it where it is, or takes it to the first free one.
 * If there's none it's left out, until someone zooms in. `clear` says whether a place is free of everything that isn't a title,
 * and it can be a few pixels less strict.
 */
export function placeNames(names: Name[], spotOf: (dot: number) => Spot, clear: (box: Box, give?: number) => boolean) {
  const taken = new Map<Name, Box>();
  const free = (box: Box, give: number) => clear(box, give) && ![...taken.values()].some((other) => meet(box, other, APART - give));
  const waiting: Name[] = [];
  const take = (name: Name, side: number, box: Box) => {
    name.side = side;
    taken.set(name, box);
  };
  // Everyone who can have their own place gets it first.
  for (const name of names) {
    const box = name.seat >= 0 && sidesOf(name, spotOf(name.dot))[name.seat];
    if (box && free(box, GIVE)) take(name, name.seat, box);
    else waiting.push(name);
  }
  for (const name of waiting) {
    const boxes = sidesOf(name, spotOf(name.dot));
    const side = name.side >= 0 && free(boxes[name.side], GIVE) ? name.side : boxes.findIndex((box) => free(box, 0));
    if (side >= 0) take(name, side, boxes[side]);
  }
  return taken;
}
