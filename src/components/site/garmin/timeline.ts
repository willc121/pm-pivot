// What the Garmin page shows at every scroll position, in screen heights from the top.
import { curve } from "../stage/terrain/path";

/** What the page shows, in order. Each one's words take over at `at`, and its chart is settled by `rest`. */
export const steps = [
  { name: "lead", at: 0, rest: 0 },
  { name: "activities", at: 0.42, rest: 1 },
  { name: "fitness", at: 1.5, rest: 2.2 },
  { name: "ask", at: 2.42, rest: 2.85 },
] as const;
export type Step = (typeof steps)[number]["name"];
export const stepAt = (s: number) => Math.max(0, steps.findLastIndex(({ at }) => s >= at));
/** How far the page scrolls while the chart stays put. */
export const pinned = 3.15;

/** Which step's chart is showing, counted from 0. In between, one is turning into the next. */
export const sceneAt = curve([
  [0.08, 0],
  [0.82, 1],
  [1.2, 1],
  [1.9, 2],
  [2.3, 2],
  [2.6, 3],
]);
/** How visible the VO2 max line is, and how far across the chart it has been drawn. */
export const fitnessAt = curve([
  [1.35, 0],
  [1.6, 1],
]);
export const drawnAt = curve([
  [1.45, 0],
  [2.12, 1],
]);
