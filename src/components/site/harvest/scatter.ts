import { random } from "./math";
import type { Play } from "./play";
import type { View } from "./view";
import { SIZE } from "./wall";

/** Where each square starts, on the letters that are on the screen right now, and how big it is there. */
export function scatter(count: number, view: View, drawn: HTMLCanvasElement, play: Play | null): [number, number, number][] {
  const { w, ceiling, floor, dpr, cell, row, seam, stacked } = view;
  if (play?.theirs) {
    const { spots, theirs } = play;
    const found: [number, number, number][] = [];
    for (let tries = 0; found.length < count && tries < 60000; tries++) {
      const side = random(2);
      const [left, top] = spots[side];
      const x = (left % cell) + (random(Math.ceil(w / cell)) - 1) * cell;
      const y = (top % row) + (random(Math.ceil((floor - 60) / row)) - 1) * row;
      if (y < ceiling || (stacked ? y : x) < seam !== !side) continue;
      const [column, line] = [Math.round((x - left) / cell) & (SIZE - 1), Math.round((y - top) / row) & (SIZE - 1)];
      if (theirs.places[side][(line * SIZE + column) * 2 + 1]) found.push([x + cell * 0.2, y + row * 0.4, 3]);
    }
    if (found.length === count) return found;
  }
  // The big letters, or whatever else is there.
  const shrink = 4;
  const small = document.createElement("canvas");
  [small.width, small.height] = [Math.ceil(drawn.width / shrink), Math.ceil(drawn.height / shrink)];
  const g = small.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(drawn, 0, 0, small.width, small.height);
  const { data } = g.getImageData(0, 0, small.width, small.height);
  const ink: number[] = [];
  for (let i = 0; i < small.width * small.height; i++) if (data[i * 4 + 3] > 26) ink.push(i);
  return Array.from({ length: count }, () => {
    if (ink.length < 40) return [Math.random() * w, Math.random() * floor, 3];
    const i = ink[random(ink.length)];
    return [((i % small.width) * shrink) / dpr, (Math.floor(i / small.width) * shrink) / dpr, 3];
  });
}
