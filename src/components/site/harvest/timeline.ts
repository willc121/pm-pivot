import { flight, moments } from "./flight";

/** The years on the slider. */
export const [FIRST, LAST] = [2026, 2045];

/**
 * The data's story, in screens of scrolling. Each picture stands finished between `from` and `to`. In between, one turns into the
 * next.
 */
const holds = [
  { from: 1.02, to: 1.3 },
  { from: 2.04, to: 2.5 },
  { from: 3.28, to: 3.9 },
  // The machine, four times, smaller each time.
  { from: 4.62, to: 4.8 },
  { from: 5.22, to: 5.42 },
  { from: 5.77, to: 5.95 },
  { from: 6.5, to: 6.8 },
  { from: 8.08, to: 8.5 },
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

/** Gives every picture at least `least` screens of scrolling. `end` is where the page goes on to something else. */
function pace(holds: { from: number; to: number }[], end: number, least: number) {
  const spare = holds.map(({ from, to }) => Math.max(0, least - (to - from)));
  let late = 0;
  const stops = holds.map(({ from }, i) => {
    const at = from + late + 0.06;
    late += spare[i];
    return at;
  });
  return {
    /** How much scrolling it takes. */
    length: end + late,
    /** Where to scroll to see each picture finished. */
    stops,
    /** Where the story is at a scroll position. */
    storyAt(scroll: number) {
      let late = 0;
      for (const [i, { from, to }] of holds.entries()) {
        const into = scroll - from - late;
        if (into <= 0) break;
        const length = to - from;
        if (into < length + spare[i]) return from + (into * length) / (length + spare[i]);
        late += spare[i];
      }
      return scroll - late;
    },
  };
}

/** On touch screens one hard swipe covers several screens, so every picture gets more room. harvest.css also stops the swipe. */
export const paces = { wheel: pace(holds, END, 0), touch: pace(holds, END, 0.9) };
/** The quotes, which come before the data. */
export const flights = { wheel: pace(moments, flight.end, 0), touch: pace(moments, flight.end, 0.72) };

const pictures = holds.map(({ from, to }) => (from + to) / 2);
/** Without motion, the page goes from one finished picture straight to the next. */
export const nearestPicture = (at: number) =>
  pictures.reduce((best, picture) => (Math.abs(picture - at) < Math.abs(best - at) ? picture : best));
