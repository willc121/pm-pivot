// Makes src/content/days.ts: whether the Black Hawks could have flown on each real day.
// node scripts/medevac-days.mjs [folder with the records, if they're already downloaded]
//
// What the airfields at Mazar-e-Sharif (OAMS) and Bagram (OAIX) reported comes from the Iowa Environmental Mesonet:
// https://mesonet.agron.iastate.edu/request/download.phtml?network=AF__ASOS
// What the weather station at the Salang Pass reported comes from NOAA: https://www.ncei.noaa.gov/products/land-based-station/integrated-surface-database
// None of it is kept here. The days are the ones all three reported on, when it mattered.
import { readFileSync, writeFileSync } from "node:fs";

/** By law, flying by sight to an airport takes this much: 14 CFR 91.155. In miles and feet. */
const AIRPORT = { visibility: 3, ceiling: 1000 };
/** How far they have to see at the pass, in meters, and how far above it the clouds have to be, in feet. That's the FAA's advice for mountains. */
const PASS = { visibility: 4800, above: 2000 };
/** How high the pass and its station are, in feet. The station is a little lower, on the north side. */
const [SUMMIT, STATION] = [12723, Math.round(3366 / 0.3048)];
/** When each airfield matters, how many minutes off a report can be, and between which hours it has to be. */
const TIMES = { mazar: "1240", leaving: "1100", arriving: "1410" };
const WITHIN = 75;
const HOURS = ["1000", "1600"];
/** The pass reports every three hours. These are the ones to go by, best first. */
const PASS_HOURS = [12, 9];
/** The first and last day both airfields were reporting. */
const [FROM, TO] = ["2017-11-22", "2021-07-01"];

const minutes = (clock) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(-2));

/** Reads a file with a line of names on top. Some of its values are in quotes, with commas in them. */
function table(text) {
  const [head, ...lines] = text.trim().split(/\r?\n/).map((line) => [...line.matchAll(/(?:^|,)(?:"([^"]*)"|([^,]*))/g)].map(([, quoted, plain]) => quoted ?? plain));
  return lines.map((line) => Object.fromEntries(head.map((name, i) => [name, line[i] ?? ""])));
}
async function records(name, url) {
  const folder = process.argv[2];
  if (folder) return table(readFileSync(`${folder}/${name}.csv`, "utf8"));
  // The Mesonet takes one request at a time, and says 429 when it's asked too soon.
  for (let tries = 0; ; tries++) {
    const response = await fetch(url);
    if (response.ok) return table(await response.text());
    if (response.status !== 429 || tries === 5) throw new Error(`${name}: ${response.status}`);
    await new Promise((done) => setTimeout(done, 10_000));
  }
}

/** Some of the reports only give NATO's color for how low the clouds are. This is the lowest that color can mean. */
const COLORS = { GRN: 700, YLO: 300, AMB: 200, RED: 0 };
/** How high the lowest clouds are that cover more than half the sky. In feet above the ground. */
function ceiling(row) {
  const layers = [1, 2, 3].filter((i) => /BKN|OVC|VV/.test(row[`skyc${i}`]) && row[`skyl${i}`] && row[`skyl${i}`] !== "M");
  if (layers.length) return Math.min(...layers.map((i) => Number(row[`skyl${i}`])));
  const written = row.metar.match(/\b(?:BKN|OVC|VV)(\d{3})\b/);
  if (written) return Number(written[1]) * 100;
  const color = row.metar.match(/\b(BLU|WHT|GRN|YLO|AMB|RED)\+?\b/);
  return COLORS[color?.[1]] ?? Infinity;
}
/** What an airfield reported, by day. */
async function airfield(station) {
  const query = new URLSearchParams({ station, tz: "Etc/UTC", format: "onlycomma", latlon: "no", missing: "M", trace: "T" });
  for (const name of ["vsby", "skyc1", "skyl1", "skyc2", "skyl2", "skyc3", "skyl3", "metar"]) query.append("data", name);
  [FROM, TO].forEach((date, i) => date.split("-").forEach((part, k) => query.set(["year", "month", "day"][k] + (i + 1), Number(part))));
  const days = new Map();
  for (const row of await records(station, `https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?${query}`)) {
    if (!row.vsby || row.vsby === "M") continue;
    const [date, clock] = row.valid.split(" ");
    if (minutes(clock) < minutes(HOURS[0]) || minutes(clock) > minutes(HOURS[1])) continue;
    if (!days.has(date)) days.set(date, []);
    days.get(date).push({ at: minutes(clock), visibility: Number(row.vsby), ceiling: ceiling(row) });
  }
  return days;
}
/** The report closest to a time, if there is one close enough. The first of two that are just as close. */
function near(all, time) {
  const at = minutes(time);
  const best = all?.reduce((a, b) => (Math.abs(b.at - at) < Math.abs(a.at - at) ? b : a));
  return best && Math.abs(best.at - at) <= WITHIN ? best : null;
}

/** How low clouds are in the station's own code. In feet above it, the lowest that each number can mean. */
const HEIGHTS = [0, 50, 100, 200, 300, 600, 1000, 1500, 2000, 2500];
const NONE = 22000;
/** How far they could see in that code, in meters. */
function seen(code) {
  if (code === "//") return null;
  const n = Number(code);
  if (n <= 50) return n * 100;
  if (n >= 56 && n <= 80) return (n - 50) * 1000;
  if (n >= 81 && n <= 89) return n === 89 ? 70000 : (30 + (n - 80) * 5) * 1000;
  return [30, 50, 200, 500, 1000, 2000, 4000, 10000, 20000, 50000][n - 90] ?? null;
}
/** Whether they could have crossed the pass. It's null if the station didn't say. */
function crossable(row) {
  const [visibility, clouds] = [row.VIS, row.CIG].map((value) => Number(value.split(",")[0]));
  const code = row.REM.match(/40930 \d\d([\d/])(\d\d|\/\/) ([\d/])/);
  const [, height, sight, sky] = code ?? [];
  const covered = code && row.REM.split(" 333 ")[0].match(/ 8([\d/])[\d/]{3}(?= |=)/)?.[1];
  const far = visibility === 999999 ? code && seen(sight) : visibility;
  if (far === null || far === undefined) return null;
  // At 9 the sky can't be seen from there.
  if (far < PASS.visibility || sky === "9") return false;
  let low = clouds;
  if (clouds === 99999) {
    if (height && height !== "/") low = height === "9" ? NONE : HEIGHTS[Number(height)];
    else if (sky === "0") low = NONE;
    else return null;
  }
  // Clouds that cover less than five eighths of the sky leave room to get through.
  if (/\d/.test(covered ?? "") && Number(covered) < 5) return true;
  return STATION + low / 0.3048 >= SUMMIT + PASS.above;
}
/** Whether the pass was open, by day. */
async function passes() {
  const reports = new Map();
  for (let year = Number(FROM.slice(0, 4)); year <= Number(TO.slice(0, 4)); year++) {
    const url = `https://www.ncei.noaa.gov/data/global-hourly/access/${year}/40930099999.csv`;
    for (const row of await records(`salang-${year}`, url)) reports.set(row.DATE.slice(0, 13), row);
  }
  return (date) => {
    for (const hour of PASS_HOURS) {
      const row = reports.get(`${date}T${String(hour).padStart(2, "0")}`);
      const open = row ? crossable(row) : null;
      if (open !== null) return open;
    }
    return null;
  };
}

const mazar = await airfield("OAMS");
const bagram = await airfield("OAIX");
const pass = await passes();
const open = ({ visibility, ceiling }) => visibility >= AIRPORT.visibility && ceiling >= AIRPORT.ceiling;
const days = [];
for (const date of [...bagram.keys()].sort()) {
  const fields = [near(mazar.get(date), TIMES.mazar), near(bagram.get(date), TIMES.leaving), near(bagram.get(date), TIMES.arriving)];
  const over = pass(date);
  if (over === null || fields.some((report) => !report)) continue;
  days.push({ date, flags: [...fields.map(open), over].reduce((sum, flag) => sum * 2 + Number(flag), 0) });
}

const text = days.map(({ flags }) => flags.toString(16)).join("");
writeFileSync(
  new URL("../src/content/days.ts", import.meta.url),
  `// Made by scripts/medevac-days.mjs, from the weather reported at Mazar-e-Sharif, at Bagram and at the Salang Pass.
export const from = "${days[0].date}";
export const to = "${days.at(-1).date}";
/**
 * A character for each day all three reported on. In base 16, its four bits say whether the Black Hawks could have landed at
 * Mazar-e-Sharif at ${TIMES.mazar}Z, left Bagram at ${TIMES.leaving}Z, landed there at ${TIMES.arriving}Z, and crossed the pass.
 */
export const weather =
  ${text.match(/.{1,110}/g).map((line) => `"${line}"`).join(" +\n  ")};
`,
);
const all = days.filter(({ flags }) => flags === 15).length;
console.log(`${days.length} days, ${days[0].date} to ${days.at(-1).date}. Meeting halfway works on ${Math.round((100 * all) / days.length)}% of them.`);
