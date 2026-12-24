// What the Garmin drawings share. Nothing here knows which years there are. That comes with the data.

/** Every activity, packed small enough to send to the browser. */
export type History = {
  firstYear: number;
  lastYear: number;
  /** Days since the one before, kind and minutes, all in one flat list. The first is counted from January 1, 1970. */
  activities: number[];
};
/** Every VO2 max reading, packed the same way. */
export type Fitness = {
  /** Days since the one before, and value. */
  readings: number[];
  /** Which readings carry a number on the chart: the lowest before the peak, the peak and the latest. */
  marks: readonly [number, number, number];
};
/** What the first question is about, so the chart can move in on it. */
export type Focus = { year: number; kind: number };

/** Drawn in this order, so the short daily runs sit in front of the long days out. */
export const kinds = [
  { name: "Trail runs", color: "#c97a48", types: ["trail_running"] },
  { name: "Everything else", color: "#7d858f", types: [] },
  { name: "Rides", color: "#5c86cc", types: ["cycling"] },
  // Garmin counts these apart from outdoor runs, so they stay dim when only those are lit.
  { name: "Runs", color: "#f1e2cf", types: ["treadmill_running", "indoor_running"] },
  { name: "Runs", color: "#f1e2cf", types: ["running"] },
] as const;
const REST = 1;
export const kindOf = (type: string) => {
  const kind = kinds.findIndex(({ types }) => (types as readonly string[]).includes(type));
  return kind < 0 ? REST : kind;
};
export const key = ["Runs", "Trail runs", "Rides", "Everything else"].map((name) => kinds.find((k) => k.name === name)!);

/** Whole days since January 1, 1970. */
export const dayOf = (year: number, month = 0, date = 1) => Date.UTC(year, month, date) / 864e5;
/** The first day on the chart, and the day after the last. */
export const spanOf = ({ firstYear, lastYear }: History) => [dayOf(firstYear), dayOf(lastYear + 1)] as const;
export const yearsOf = ({ firstYear, lastYear }: History) =>
  Array.from({ length: lastYear - firstYear + 1 }, (_, i) => firstYear + i);
/** The years a question names, if the data covers them. */
export const yearsIn = (text: string, history: History) =>
  yearsOf(history).filter((year) => new RegExp(`\\b${year}\\b`).test(text));

/** One line on the chart. `length` is 0 to 1. */
export type Activity = { day: number; kind: number; length: number };
export type Reading = { day: number; value: number };

export function readActivities({ activities }: History): Activity[] {
  let [day, longest] = [0, 0];
  for (let i = 2; i < activities.length; i += 3) longest = Math.max(longest, activities[i]);
  return Array.from({ length: activities.length / 3 }, (_, i) => {
    const [gap, kind, minutes] = activities.slice(i * 3, i * 3 + 3);
    day += gap;
    // Evens out the range a little, so a half hour run still shows next to a 13 hour day.
    return { day, kind, length: (Math.max(4, minutes) / longest) ** 0.6 };
  });
}

export function readReadings({ readings }: Fitness): Reading[] {
  let day = 0;
  return Array.from({ length: readings.length / 2 }, (_, i) => ({
    day: (day += readings[i * 2]),
    value: readings[i * 2 + 1],
  }));
}
