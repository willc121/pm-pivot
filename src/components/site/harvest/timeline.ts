import { createTimeline, type Moment } from "../scroll/timeline";
import { flight, rests } from "./flight";

/** The years on the slider. */
export const [FIRST, LAST] = [2026, 2045];

/**
 * The data's part of the story, in screens of scrolling. Each picture stands finished between `from` and `to`. In between,
 * one turns into the next, and that takes `takes` seconds.
 */
const pictures = [
  { from: 1.02, to: 1.3, takes: 1.7 },
  { from: 2.04, to: 2.5, takes: 1.4 },
  { from: 3.28, to: 3.9, takes: 1.6 },
  // The machine, four times, smaller each time.
  { from: 4.62, to: 4.8, takes: 1.6 },
  { from: 5.22, to: 5.42, takes: 1.1 },
  { from: 5.77, to: 5.95, takes: 1.1 },
  { from: 6.5, to: 6.8, takes: 1.2 },
  { from: 8.08, to: 8.5, takes: 1.8 },
];
/** The notes have covered the last picture. */
const END = 9.5;

/** When each part's words are up. */
export const parts = {
  ask: [0.7, 1.42],
  ready: [1.8, 2.62],
  network: [2.98, 4.02],
  machine: [4.34, 6.9],
  left: [7.52, Infinity],
} as const;
export type Part = keyof typeof parts;

/**
 * Qubits, and when each estimate arrives and leaves. They're for breaking RSA-2048, except the first, which is for a
 * 2,000-bit number. The designs from 2026 assume other hardware than the earlier ones, and some would take much longer.
 */
export const machines = [
  { qubits: 1e9, year: 2012, arrives: 4.6, leaves: 4.8 },
  { qubits: 2e7, year: 2019, arrives: 5.2, leaves: 5.42 },
  { qubits: 1e6, year: 2025, arrives: 5.75, leaves: 5.95 },
  { qubits: 1e5, year: 2026, arrives: 6.3, leaves: 6.8 },
];

/** The page stops at a finished picture, just before it starts turning into the next one. */
const stopAt = ({ from, to, takes }: Omit<Moment, "at">, since = 0) => ({
  at: since + to - 0.04,
  from: since + from,
  to: since + to,
  takes,
  still: true,
});
/** The demo, the quotes, and then the data, which starts where the quotes end. */
export const timeline = createTimeline(
  [
    { at: 0, from: 0, to: 0.03, takes: 0 },
    ...rests.map((rest) => stopAt(rest)),
    ...pictures.map((picture) => stopAt(picture, flight.end)),
  ],
  flight.end + END,
);
/** Which moments are the quotes', counted from the top. The rest are the data's. */
export const QUOTES = rests.length;

const middles = pictures.map(({ from, to }) => (from + to) / 2);
/** Without motion, the page goes from one finished picture straight to the next. */
export const nearestPicture = (at: number) =>
  middles.reduce((best, picture) => (Math.abs(picture - at) < Math.abs(best - at) ? picture : best));
