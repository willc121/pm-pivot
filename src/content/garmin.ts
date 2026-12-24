import "server-only";
import { dayOf, kindOf, yearsOf, type Fitness, type History, type Story } from "@/components/site/garmin/chart";
import snapshot from "./garmin.json";

// garmin.json is a fixed copy of Will's Garmin history. Each activity is its date, type, kilometers and minutes, oldest
// first. Then come his VO2 max readings, his training load for each of the last twelve weeks by the day the week ends,
// Garmin's last race predictions and his heart rate zones.
// The charts, their captions and everything the model knows are worked out from it here, so adding another year to that
// file is all it takes. The answers on the page are quotes, and live in answers.ts.

/** The tools compared on the page both count these as runs. */
const TREADMILL = ["treadmill_running", "indoor_running"];
const activities = snapshot.activities.map(([date, type, km, minutes]) => ({
  date: date as string,
  type: TREADMILL.includes(type as string) ? "running" : (type as string),
  km: km as number,
  hours: (minutes as number) / 60,
}));
const readings = snapshot.vo2max.map(([date, value]) => ({ date: date as string, value: value as number }));
const [first, last] = [activities[0].date, activities.at(-1)!.date];

const day = (date: string) => {
  const [year, month, d] = date.split("-").map(Number);
  return dayOf(year, month - 1, d);
};
const say = (date: string | Date, format: Intl.DateTimeFormatOptions) =>
  new Date(date).toLocaleDateString("en-US", { ...format, timeZone: "UTC" });
const fully = (date: string | Date) => say(date, { month: "long", day: "numeric", year: "numeric" });
const month = (date: string) => say(date, { month: "short", year: "numeric" });

const values = readings.map((r) => r.value);
const peak = values.indexOf(Math.max(...values));
const low = values.indexOf(Math.min(...values.slice(0, peak + 1)));
const latest = values.length - 1;

export const history: History = {
  firstYear: Number(first.slice(0, 4)),
  lastYear: Number(last.slice(0, 4)),
  activities: activities.flatMap(({ date, type, hours }, i) => [
    day(date) - (i ? day(activities[i - 1].date) : 0),
    kindOf(type),
    Math.max(1, Math.round(hours * 60)),
  ]),
};
export const fitness: Fitness = {
  readings: readings.flatMap(({ date, value }, i) => [day(date) - (i ? day(readings[i - 1].date) : 0), value]),
  marks: [low, peak, latest],
};

const clock = (seconds: number) => {
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60];
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
};
const isRun = ({ type }: { type: string }) => type.endsWith("running");

const stretches: Story["stretches"] = [];
for (const year of yearsOf(history)) {
  const list = activities.filter(({ date }) => date.startsWith(String(year)));
  const rides = list.filter(({ type }) => type === "cycling").length;
  const name = list.filter(isRun).length > rides ? "Running" : "Cycling";
  const before = stretches.at(-1);
  if (before?.name === name) before.range = [before.range[0], dayOf(year + 1)];
  else stretches.push({ name, range: [dayOf(year), dayOf(year + 1)] });
}

// The watch doesn't know which runs were races. Will named this one.
const races: Record<string, { short: string; name: string }> = {
  "2026-04-20": { short: "Boston", name: "the Boston Marathon" },
};
const MARATHON = 42.195;
const { racePredictions: predicted, heartRate } = snapshot;
const raceIndex = activities.findLastIndex((a) => isRun(a) && a.km >= MARATHON && a.date in races);
const race = activities[raceIndex];
const raceSeconds = Math.round(race.hours * 3600);
const [raceYear, raceMonth] = race.date.split("-").map(Number);

const weeks = snapshot.trainingLoad.map(([date, load]) => ({ end: date as string, load: load as number }));
const lastFour = weeks.slice(-4);
const usual = lastFour.reduce((total, { load }) => total + load, 0) / lastFour.length;
const weeksFrom = day(weeks[0].end) - 6;

export const story: Story = {
  stretches,
  race: {
    index: raceIndex,
    name: races[race.date].short,
    time: clock(raceSeconds),
    guess: { time: clock(predicted.seconds.marathon), share: predicted.seconds.marathon / raceSeconds },
    // From the start of its year to the end of the month after it.
    range: [dayOf(raceYear), dayOf(raceYear, raceMonth + 1)],
  },
  load: {
    weeks: weeks.map(({ end, load }) => ({ end: day(end), load })),
    usual: Math.round(usual),
    range: [weeksFrom, day(weeks.at(-1)!.end) + 1],
  },
};

export const captions = {
  activities: `${activities.length.toLocaleString("en-US")} activities, ${month(first)} to ${month(last)}`,
  race: `${races[race.date].short}, ${fully(race.date)}, and the runs before it`,
  fitness: `${readings.length} readings, ${month(readings[0].date)} to ${month(readings.at(-1)!.date)}`,
  load: `${say(new Date(weeksFrom * 864e5), { month: "long", day: "numeric" })} to ${fully(weeks.at(-1)!.end)}`,
};

// Everything the model gets to see, in words.

const round = (n: number, digits = 0) => Number(n.toFixed(digits)).toLocaleString("en-US");
const sum = (list: typeof activities, of: "km" | "hours") => list.reduce((total, a) => total + a[of], 0);
const named = (type: string) => type.replace(/_v2$/, "").replaceAll("_", " ");
const far = (km: number) => {
  const miles = km * 0.621371;
  return `${round(miles, miles < 100 ? 1 : 0)} miles (${round(km, km < 100 ? 1 : 0)} km)`;
};

function group<T>(list: T[], by: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of list) groups.set(by(item), [...(groups.get(by(item)) ?? []), item]);
  return [...groups];
}

const totals = (name: string, list: typeof activities) => {
  const km = sum(list, "km");
  return `- ${name}: ${list.length}${km ? `, ${far(km)}` : ""}, ${round(sum(list, "hours"), 1)} hours`;
};
const byType = (list: typeof activities) =>
  [
    ...group(list, (a) => a.type)
      .sort((a, b) => b[1].length - a[1].length)
      .map(([type, of]) => totals(named(type), of)),
    totals("running and trail running together", list.filter(isRun)),
  ].join("\n");

const yearly = group(activities, (a) => a.date.slice(0, 4))
  .map(([year, list]) => `${year}: ${list.length} activities, ${round(sum(list, "hours"))} hours\n${byType(list)}`)
  .join("\n");

const weekly = weeks
  .map(({ end, load }) => {
    const day = Date.parse(end);
    const list = activities.filter(({ date }) => Date.parse(date) > day - 7 * 864e5 && Date.parse(date) <= day);
    return `- week ending ${fully(end)}: load ${load}, ${round(sum(list, "hours"), 1)} hours, ${list.length} activities`;
  })
  .join("\n");

const fitnessByYear = group(readings, (r) => r.date.slice(0, 4))
  .map(([year, list]) => {
    const all = list.map((r) => r.value);
    const mean = all.reduce((a, b) => a + b, 0) / all.length;
    return `- ${year}: lowest ${Math.min(...all)}, highest ${Math.max(...all)}, average ${round(mean, 1)}, last ${all.at(-1)}`;
  })
  .join("\n");
const [lowest, highest] = [Math.min(...values), Math.max(...values)];
const datesOf = (value: number) =>
  readings
    .filter((r) => r.value === value)
    .map((r) => fully(r.date))
    .join("; ");

const longest = ["running", "trail_running", "cycling", "hiking", "walking"]
  .map((type) => {
    const list = activities.filter((a) => a.type === type);
    const [distance, time] = (["km", "hours"] as const).map((of) => list.reduce((a, b) => (b[of] > a[of] ? b : a)));
    return `- ${named(type)}: farthest ${far(distance.km)} on ${fully(distance.date)}, longest ${round(time.hours, 1)} hours on ${fully(time.date)}`;
  })
  .join("\n");

const marathons = activities
  .filter((a) => isRun(a) && a.km >= MARATHON)
  .map(({ date, type, km, hours }) => {
    const what = date in races ? `${races[date].name}, a race` : named(type);
    return `- ${fully(date)}, ${what}: ${far(km)} in ${clock(Math.round(hours * 3600))}`;
  })
  .join("\n");

const zones = heartRate.zoneFloors
  .map((floor, i, all) => `zone ${i + 1} is ${floor} to ${i < all.length - 1 ? all[i + 1] - 1 : heartRate.max}`)
  .join(", ");

export const coverage = { from: fully(first), to: fully(last) };

export const facts = `ACTIVITIES BY YEAR. Treadmill runs are counted as running.
${yearly}

WHAT HE DID MOST, counting running and trail running together: ${stretches
  .map(({ name, range: [from, to] }) => {
    const [a, b] = [from, to - 1].map((d) => new Date(d * 864e5).getUTCFullYear());
    return `${name.toLowerCase()} from ${a} to ${b}`;
  })
  .join(", then ")}.

ALL YEARS TOGETHER: ${activities.length} activities, ${round(sum(activities, "hours"))} hours
${byType(activities)}

LONGEST SINGLE ACTIVITIES
${longest}

LAST TWELVE WEEKS. Load is Garmin's training load, how hard a week was on his body, added up for the week.
${weekly}
The last week was ${weeks.at(-1)!.load}. The average of the last four weeks is ${round(usual)}.

VO2 MAX, Garmin's estimate of aerobic fitness, by year
${fitnessByYear}
Highest: ${highest}, on ${datesOf(highest)}. Lowest: ${lowest}, on ${datesOf(lowest)}. Latest: ${values[latest]}, on ${fully(readings[latest].date)}.

RUNS OF MARATHON DISTANCE OR LONGER, as his watch recorded them. Only the ones marked as a race are known to be one.
${marathons}

RACE TIMES GARMIN PREDICTED on ${fully(predicted.date)}, the last predictions there are. These are estimates, not races he ran.
${Object.entries(predicted.seconds)
  .map(([race, seconds]) => `- ${race}: ${clock(seconds)}`)
  .join("\n")}

HEART RATE, in beats per minute: maximum ${heartRate.max}, lactate threshold ${heartRate.lactateThreshold}, ${zones}.`;

/** "in early 2016", "in June 2019" or "at the end of 2025". */
const roughly = (date: string) => {
  const [year, m] = date.split("-").map(Number);
  if (m <= 3) return `in early ${year}`;
  return m >= 11 ? `at the end of ${year}` : `in ${say(date, { month: "long" })} ${year}`;
};
const reading = (index: number) => `${readings[index].value} ${roughly(readings[index].date)}`;
/** What get_vo2max finds, in a sentence or two. */
export const vo2max = `${reading(latest)}. It peaked at ${reading(peak)}, up from ${reading(low)}.`;
