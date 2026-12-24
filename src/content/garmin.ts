import "server-only";
import { dayOf, kindOf, type Fitness, type Focus, type History } from "@/components/site/garmin/chart";
import snapshot from "./garmin.json";

// garmin.json is a fixed copy of Will's Garmin history. Each activity is its date, type, kilometers and minutes, oldest
// first. Then come his VO2 max readings, his training load for each of the last twelve weeks by the day the week ends,
// Garmin's last race predictions and his heart rate zones.
// The charts, their captions, both answers on the page and everything the model knows are worked out from it here, so
// adding another year to that file is all it takes.

const activities = snapshot.activities.map(([date, type, km, minutes]) => ({
  date: date as string,
  type: type as string,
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
export const captions = {
  activities: `${activities.length.toLocaleString("en-US")} activities, ${month(first)} to ${month(last)}`,
  fitness: `${readings.length} readings, ${month(readings[0].date)} to ${month(readings.at(-1)!.date)}`,
};

// Everything the model gets to see, in words.

const round = (n: number, digits = 0) => Number(n.toFixed(digits)).toLocaleString("en-US");
const sum = (list: typeof activities, of: "km" | "hours") => list.reduce((total, a) => total + a[of], 0);
const clock = (seconds: number) => {
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60];
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
};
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

function byType(list: typeof activities) {
  return group(list, (a) => a.type)
    .sort((a, b) => b[1].length - a[1].length)
    .map(([type, of]) => {
      const km = sum(of, "km");
      return `- ${named(type)}: ${of.length}${km ? `, ${far(km)}` : ""}, ${round(sum(of, "hours"), 1)} hours`;
    })
    .join("\n");
}

const yearly = group(activities, (a) => a.date.slice(0, 4))
  .map(([year, list]) => `${year}: ${list.length} activities, ${round(sum(list, "hours"))} hours\n${byType(list)}`)
  .join("\n");

const weeks = snapshot.trainingLoad.map(([date, load]) => ({ end: date as string, load: load as number }));
const weekly = weeks
  .map(({ end, load }) => {
    const day = Date.parse(end);
    const list = activities.filter(({ date }) => Date.parse(date) > day - 7 * 864e5 && Date.parse(date) <= day);
    return `- week ending ${fully(end)}: load ${load}, ${round(sum(list, "hours"), 1)} hours, ${list.length} activities`;
  })
  .join("\n");
const lastFour = weeks.slice(-4);
const usual = lastFour.reduce((total, { load }) => total + load, 0) / lastFour.length;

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

// The watch doesn't know which runs were races. Will named this one.
const races: Record<string, string> = { "2026-04-20": "the Boston Marathon" };
const MARATHON = 42.195;
const marathons = activities
  .filter(({ type, km }) => type.endsWith("running") && km >= MARATHON)
  .map(({ date, type, km, hours }) => {
    const race = races[date];
    return `- ${fully(date)}, ${race ? `${race}, a race` : named(type)}: ${far(km)} in ${clock(Math.round(hours * 3600))}`;
  })
  .join("\n");

const { racePredictions: predicted, heartRate } = snapshot;
const zones = heartRate.zoneFloors
  .map((floor, i, all) => `zone ${i + 1} is ${floor} to ${i < all.length - 1 ? all[i + 1] - 1 : heartRate.max}`)
  .join(", ");

export const coverage = { from: fully(first), to: fully(last) };

export const facts = `ACTIVITIES BY YEAR
${yearly}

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

// Will's own questions for Claude. He first asked the first one about 2025. The answers are worked out, not written down.

const askedAbout = 2026;
const thatYear = activities.filter((a) => a.date.startsWith(String(askedAbout)));
const [favorite, favorites] = group(thatYear, (a) => a.type).sort((a, b) => b[1].length - a[1].length)[0];
/** "in early 2016", "in June 2019" or "at the end of 2025". */
const roughly = (date: string) => {
  const [year, m] = date.split("-").map(Number);
  if (m <= 3) return `in early ${year}`;
  return m >= 11 ? `at the end of ${year}` : `in ${say(date, { month: "long" })} ${year}`;
};
const reading = (index: number) => `${readings[index].value} ${roughly(readings[index].date)}`;

export const focus: Focus = { year: askedAbout, kind: kindOf(favorite) };
export const questions = {
  activities: {
    question: `What activity did I do most in ${askedAbout}?`,
    tool: "get_activities",
    answer: `${named(favorite).replace(/^./, (c) => c.toUpperCase())}. It was ${favorites.length} of ${thatYear.length} activities, and ${round(sum(favorites, "hours"))} hours.`,
  },
  fitness: {
    question: "What’s my VO2 max?",
    tool: "get_vo2max",
    answer: `${reading(latest)}. It peaked at ${reading(peak)}, up from ${reading(low)}.`,
  },
};
