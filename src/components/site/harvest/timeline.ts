/** The years on the slider. */
export const [FIRST, LAST] = [2026, 2045];

/**
 * The story, in screens of scrolling. Each picture stands finished between `from` and `to`. In between, one turns into the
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

/** Qubits, and when each estimate arrives and leaves. */
export const machines = [
  { qubits: 1e9, year: 2012, arrives: 4.6, leaves: 4.8 },
  { qubits: 2e7, year: 2019, arrives: 5.2, leaves: 5.42 },
  { qubits: 1e6, year: 2025, arrives: 5.75, leaves: 5.95 },
  { qubits: 1e5, year: 2026, arrives: 6.3, leaves: 6.8 },
];

/** Gives every picture at least `least` screens of scrolling. */
function pace(least: number) {
  const spare = holds.map(({ from, to }) => Math.max(0, least - (to - from)));
  let late = 0;
  const stops = holds.map(({ from }, i) => {
    const at = from + late + 0.06;
    late += spare[i];
    return at;
  });
  return {
    screens: END + 1 + late,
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

/** Phones and tablets, where one hard swipe covers several screens. Matches harvest.css, which also stops the swipe. */
export const TOUCH = "(hover: none) and (pointer: coarse)";
export const paces = { wheel: pace(0), touch: pace(0.9) };

const pictures = [0, ...holds.map(({ from, to }) => (from + to) / 2)];
/** Without motion, the page goes from one finished picture straight to the next. */
export const nearestPicture = (at: number) =>
  pictures.reduce((best, picture) => (Math.abs(picture - at) < Math.abs(best - at) ? picture : best));
