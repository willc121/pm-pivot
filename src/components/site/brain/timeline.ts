import { createTimeline } from "../scroll/timeline";
import { steps } from "./steps";

/** How far the page scrolls while the web stays put. */
export const pinned = steps[steps.length - 1].leaves;
/** The page stops at each step, just before it starts turning into the next. */
export const timeline = createTimeline(
  steps.map(({ drawn, leaves, takes }) => ({ at: drawn && leaves - 0.04, from: drawn, to: leaves, takes, still: true })),
  pinned + 1,
);
