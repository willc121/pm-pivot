// What the Garmin page shows at every scroll position, in screen heights from the top.
import { createTimeline } from "../scroll/timeline";
import { curve } from "../stage/terrain/path";
import type { Layer } from "./draw";

/**
 * What the page shows, in order. Each one's words take over at `at`. Its chart has settled by `settled`, everything on it is
 * drawn by `drawn`, and it starts turning into the next one at `leaves`. Getting there from the one before takes that many
 * seconds.
 */
export const steps = [
  { name: "lead", at: 0, settled: 0, drawn: 0, leaves: 0.08, takes: 0 },
  { name: "years", at: 0.42, settled: 0.8, drawn: 1, leaves: 1.3, takes: 1.5 },
  { name: "boston", at: 1.52, settled: 1.92, drawn: 2.14, leaves: 2.32, takes: 1.6 },
  { name: "fitness", at: 2.52, settled: 2.95, drawn: 3.12, leaves: 3.36, takes: 1.6 },
  { name: "load", at: 3.57, settled: 3.96, drawn: 4.14, leaves: 4.4, takes: 1.6 },
  { name: "ask", at: 4.6, settled: 4.86, drawn: 4.86, leaves: 5.3, takes: 1.3 },
] as const;
export type Step = (typeof steps)[number]["name"];
export const stepAt = (s: number) => Math.max(0, steps.findLastIndex(({ at }) => s >= at));
/** How far the page scrolls while the chart stays put. */
export const pinned = steps.at(-1)!.leaves;
/** The page stops at each one, just before it starts turning into the next. */
export const timeline = createTimeline(
  steps.map(({ drawn, leaves, takes }) => ({ at: drawn && leaves - 0.04, from: drawn, to: leaves, takes, still: true })),
  pinned + 1,
);

/** Which step's chart is showing, counted from 0. In between, one is turning into the next. */
export const sceneAt = curve(
  steps.flatMap(({ settled, leaves }, i): [number, number][] => [
    [settled, i],
    [leaves, i],
  ]),
);

/** Comes in, gets drawn, and goes when its step does. */
const layer = (step: Step, starts: number) => {
  const { drawn, leaves } = steps.find(({ name }) => name === step)!;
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
  stretches: layer("years", 0.5),
  race: layer("boston", 1.64),
  fitness: layer("fitness", 2.5),
  load: layer("load", 3.64),
};
