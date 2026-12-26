import { meet, type Box } from "./names";

type Place = [x: number, y: number];
/** How big the label is, and how big its note is. */
type Label = { wide: number; tall: number; radius: number };

/** Room between a label and its note, and between it and the links, in pixels. */
const GAPS = [12, 20];
const CLEAR = 4;
/** Room around the dots at the ends of the links. */
const DOT = 7;

/** Every place the label can go, best first: beside its note, further up or down from there, and then above or below it. */
function placesFor({ wide, tall, radius }: Label): Box[] {
  const places = GAPS.map((gap) => radius + gap).flatMap((gap) => [
    ...[0.5, 0.3, 0.7, 0.1, 0.9, -0.1, 1.1, -0.25, 1.25, -0.4, 1.4].flatMap((up) => [gap, -gap - wide].map((left) => [left, -tall * up])),
    ...[0.5, 0.3, 0.7, 0.1, 0.9].flatMap((back) => [gap, -gap - tall].map((top) => [-wide * back, top])),
  ]);
  return places.map(([left, top]) => [left, top, left + wide, top + tall]);
}

/** Whether the line from the note to one end of a link goes through a box, or the dot at the end is in it. The note is at 0, 0. */
function crosses([x, y]: Place, box: Box) {
  const [left, top, right, bottom] = [box[0] - CLEAR, box[1] - CLEAR, box[2] + CLEAR, box[3] + CLEAR];
  if (meet(box, [x - DOT, y - DOT, x + DOT, y + DOT])) return true;
  // How far along the line it gets in, and out again.
  const [ins, outs] = [
    [x, left, right],
    [y, top, bottom],
  ].reduce(
    ([from, to], [way, low, high]) => {
      if (Math.abs(way) < 1e-6) return low <= 0 && high >= 0 ? [from, to] : [1, 0];
      const [a, b] = [low / way, high / way];
      return [Math.max(from, Math.min(a, b)), Math.min(to, Math.max(a, b))];
    },
    [0, 1],
  );
  return ins < outs;
}

/**
 * Finds a place for the label in a view that's already set: on the screen, clear of the words, and covering as few links as it
 * can. If that takes some more room, the view moves over, but no more than it has to. `notes` is everywhere the note gets to on
 * the screen, `screen` is the part of it that can be used, and `most` is how far the view can go. Returns the place and how far
 * the view moves, or null if there's no room for the label at all.
 */
export function makeRoom(label: Label, ends: Place[], notes: Place[], screen: Box, words: Box[], most: Place) {
  let best: { box: Box; move: Place } | null = null;
  let [least, shortest] = [Infinity, Infinity];
  const [xs, ys] = [0, 1].map((k) => notes.map((note) => note[k]));
  for (const box of placesFor(label)) {
    let there: Box = [Math.min(...xs) + box[0], Math.min(...ys) + box[1], Math.max(...xs) + box[2], Math.max(...ys) + box[3]];
    const go = (x: number, y: number) => (there = [there[0] + x, there[1] + y, there[2] + x, there[3] + y]);
    const x = Math.max(0, screen[0] - there[0]) || Math.min(0, screen[2] - there[2]);
    go(x, 0);
    // The words are at the bottom, so it gets away from them by going up.
    const up = words.filter((other) => meet(there, other, CLEAR)).map((other) => other[1] - CLEAR - there[3]);
    const y = Math.max(0, screen[1] - there[1]) || Math.min(0, screen[3] - there[3], ...up);
    go(0, y);
    const on = there.every((side, k) => (k < 2 ? side - screen[k] : screen[k] - side) > -0.01);
    if (!on || words.some((other) => meet(there, other, CLEAR - 0.01)) || Math.abs(x) > most[0] || Math.abs(y) > most[1]) continue;
    const covers = ends.filter((end) => crosses(end, box)).length;
    const far = Math.abs(x) + Math.abs(y);
    if (covers > least || (covers === least && far >= shortest)) continue;
    [best, least, shortest] = [{ box, move: [x, y] }, covers, far];
  }
  return best;
}

/**
 * Finds the closest view of a note that has everything it links to and its label on the screen, with the label covering none
 * of it. `ends` are where its links go in the web, counted from the note. Returns the scale, where the label goes and where
 * the note goes, counted from the middle of the room there is.
 */
export function closeUp(label: Label, ends: Place[], room: { wide: number; tall: number }, most: number) {
  for (let scale = most; scale > 0.08; scale *= 0.98) {
    const there = ends.map(([x, y]): Place => [x * scale, y * scale]);
    const [xs, ys] = [0, 1].map((k) => there.map((end) => end[k]));
    const links: Box = [Math.min(...xs) - DOT, Math.min(...ys) - DOT, Math.max(...xs) + DOT, Math.max(...ys) + DOT];
    const all = (box: Box): Box => [Math.min(links[0], box[0]), Math.min(links[1], box[1]), Math.max(links[2], box[2]), Math.max(links[3], box[3])];
    const fits = (box: Box) => {
      const [left, top, right, bottom] = all(box);
      return right - left <= room.wide && bottom - top <= room.tall;
    };
    const box = placesFor(label).find((place) => fits(place) && !there.some((end) => crosses(end, place)));
    if (!box) continue;
    const [left, top, right, bottom] = all(box);
    return { scale, label: box, note: [-(left + right) / 2, -(top + bottom) / 2] as Place };
  }
  return null;
}
