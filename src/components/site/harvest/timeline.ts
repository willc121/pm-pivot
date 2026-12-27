import { createTimeline, type Moment } from "../scroll/timeline";
import { flight, rests } from "./flight";

/** The years on the slider. */
export const [FIRST, LAST] = [2026, 2045];

/**
 * The data's part of the story, in screens of scrolling. Each picture stands finished between `from` and `to`. In between,
 * one turns into the next, and that takes `takes` seconds.
 */
const pictures = [
  // The squares come together as one block on the way here, and then sort into rows.
  { from: 1.34, to: 1.8, takes: 2.6 },
  { from: 2.58, to: 3.2, takes: 1.6 },
  // The machine, four times, smaller each time.
  { from: 3.92, to: 4.1, takes: 1.6 },
  { from: 4.52, to: 4.72, takes: 1.1 },
  { from: 5.07, to: 5.25, takes: 1.1 },
  { from: 5.8, to: 6.1, takes: 1.2 },
];
/** The notes have covered the last picture. The shade above them stays off it until the page moves on. */
const END = 7.3;

/** When each part's words are up. */
export const parts = {
  ready: [0.56, 1.92],
  network: [2.28, 3.32],
  machine: [3.64, Infinity],
} as const;
export type Part = keyof typeof parts;

/**
 * Qubits, and when each estimate arrives and leaves. They're for breaking RSA-2048, except the first, which is for a
 * 2,000-bit number. The designs from 2026 assume other hardware than the earlier ones, and some would take much longer.
 */
export const machines = [
  { qubits: 1e9, year: 2012, arrives: 3.9, leaves: 4.1 },
  { qubits: 2e7, year: 2019, arrives: 4.5, leaves: 4.72 },
  { qubits: 1e6, year: 2025, arrives: 5.05, leaves: 5.25 },
  { qubits: 1e5, year: 2026, arrives: 5.6, leaves: Infinity },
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
