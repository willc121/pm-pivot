// What the Garmin page shows at every scroll position, in screen heights from the top.
import { curve } from "../stage/terrain/path";
import type { Layer } from "./draw";

/**
 * What the page shows, in order. Each one's words take over at `at`. Its chart has settled by `settled`, and starts
 * turning into the next one at `leaves`.
 */
export const steps = [
  { name: "lead", at: 0, settled: 0, leaves: 0.08 },
  { name: "years", at: 0.42, settled: 0.8, leaves: 1.3 },
  { name: "boston", at: 1.52, settled: 1.92, leaves: 2.32 },
  { name: "fitness", at: 2.52, settled: 2.95, leaves: 3.36 },
  { name: "load", at: 3.57, settled: 3.96, leaves: 4.4 },
  { name: "ask", at: 4.6, settled: 4.86, leaves: 5.3 },
] as const;
export type Step = (typeof steps)[number]["name"];
export const stepAt = (s: number) => Math.max(0, steps.findLastIndex(({ at }) => s >= at));
/** How far the page scrolls while the chart stays put. */
export const pinned = steps.at(-1)!.leaves;

/** Which step's chart is showing, counted from 0. In between, one is turning into the next. */
export const sceneAt = curve(
  steps.flatMap(({ settled, leaves }, i): [number, number][] => [
    [settled, i],
    [leaves, i],
  ]),
);

/** Comes in, gets drawn, and goes when its step does. */
const layer = (step: Step, starts: number, drawn: number) => {
  const { leaves } = steps.find(({ name }) => name === step)!;
  const shown = curve([
    [starts - 0.05, 0],
    [starts + 0.05, 1],
    [leaves, 1],
    [leaves + 0.16, 0],
  ]);
  const progress = curve([
    [starts, 0],
    [drawn, 1],
  ]);
  return (s: number): Layer => ({ shown: shown(s), drawn: progress(s) });
};
export const layers = {
  stretches: layer("years", 0.5, 1),
  race: layer("boston", 1.64, 2.14),
  fitness: layer("fitness", 2.5, 3.12),
  load: layer("load", 3.64, 4.14),
};
