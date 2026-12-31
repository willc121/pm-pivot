// All three plans on every real day of weather. Nothing here is picked at random, so everyone gets the same days.
import { weather } from "../../../content/days";
import type { decision } from "../../../content/medevac";
import { times } from "./mission";
import { asked, lengthOf, planIds, plans, places, straight, type Leg, type PlanId } from "./plans";

/** What else could go wrong. */
export type Wrong = { breaks: boolean; weather: boolean; call: boolean };
export const wrongIds = ["breaks", "weather", "call"] as const satisfies (keyof Wrong)[];

export type Answer = keyof (typeof decision)["days"]["answers"];
/** Which answer is about what's on. With nothing on there's only the question. */
export const answerTo = (wrong: Wrong) => (wrongIds.filter((id) => wrong[id]).join(" ") || null) as Answer | null;

/** How long each of them has. In minutes. */
export const limits = {
  /** The surgeon wants this patient at Bagram by then. It counts from when the plane breaks down, and it's part of the exercise. */
  patient: 300,
  /** From the call to surgery. That's the Army's limit for someone like the next person: ATP 4-02.2, table 2-1. */
  next: 60,
};
/** The weather limits are in scripts/medevac-days.mjs. These are the rest. */
export const odds = {
  /** The repair takes up to this much longer, and any amount is as likely. A guess. In minutes. */
  late: 240,
  /** How often a Black Hawk lands broken. In fiscal 2020, 12.5% of the Air Force's HH-60G flights did. */
  broken: 1 / 8,
  /** Someone else gets hurt within this long after takeoff, and any minute is as likely. A guess. In minutes. */
  call: 360,
};
/** They only fly in pairs, so one that's broken keeps both of them on the ground. */
const PAIR = 1 - (1 - odds.broken) ** 2;
/** In the mission above it took this long from the call to surgery. What's left of the limit is how long the next person can wait for a pair. */
export const spare = limits.next - (times.airfield - times.request);

/**
 * Spreads five kinds of luck evenly over the days, each from 0 to 1. With real luck, the numbers would depend on who's asking.
 * It's the golden ratio's trick for five at once: https://extremelearning.com.au/unreasonable-effectiveness-of-quasirandom-sequences/
 */
const GOLDEN = 1.1347241384015194;
const luck = (day: number, kind: 1 | 2 | 3 | 4 | 5) => ((day + 1) * GOLDEN ** -kind + 0.5) % 1;

const { wait, there, halfway } = plans;
const [out, home] = wait.flights.plane;
const [north, on] = there.flights.pair;
const [, met] = halfway.flights.second;
/** The plane to Mazar-e-Sharif, at the speed it has to Maymana. It needs as long on the ground there. */
export const pickup = [places.mazar.at, places.bagram.at];
const hop = Math.round(((out.lands - out.leaves) * lengthOf(pickup)) / lengthOf(straight));
const load = home.leaves - out.lands;
const busy = (id: "there" | "halfway") => plans[id].ready - north.leaves;

export type Trip = {
  /** The patient's flights. */
  legs: Leg[];
  /** How many minutes after the plane broke down they reach the hospital. */
  takes: number;
  /** How long Maymana's helicopters are busy. In minutes, and without end if one of them is broken. */
  busy: number;
};
const trip = (legs: Leg[], busy: number): Trip => ({ legs, busy, takes: legs.at(-1)!.lands - asked });
const later = (way: Leg["way"], late: number, leaves: number, takes: number): Leg => ({
  way,
  leaves: leaves + late,
  lands: leaves + late + takes,
});

/** How each plan goes on one of the days. */
function fly(day: number, wrong: Wrong): Record<PlanId, Trip> {
  const flags = wrong.weather ? parseInt(weather[day], 16) : 15;
  const [mazar, leaving, arriving, pass] = [8, 4, 2, 1].map((bit) => (flags & bit) > 0);
  const late = wrong.breaks ? luck(day, 1) * odds.late : 0;
  /** Whether ours is broken at Mazar-e-Sharif, theirs is, and ours is once it's home. */
  const [ours, theirs, after] = ([2, 3, 5] as const).map((kind) => wrong.breaks && luck(day, kind) < PAIR);

  const waited = trip([later(home.way, late, home.leaves, home.lands - home.leaves)], 0);
  // Nobody can land at Mazar-e-Sharif, so nobody leaves.
  if (!mazar) return { wait: waited, there: waited, halfway: waited };
  const [back, far] = [ours || after ? Infinity : busy("halfway"), after ? Infinity : busy("there")];
  const stuck = trip([north, later(pickup, late, out.leaves + hop + load, hop)], back);
  const alone = pass && arriving && !ours ? trip([north, on], far) : stuck;
  const meets = pass && leaving && arriving && !theirs;
  return { wait: waited, there: alone, halfway: meets ? trip([north, met], back) : alone };
}

/** What's already worked out, by what's on. The page asks for the same ones a few times. */
const known = new Map<string, Record<PlanId, Trip[]>>();
/** All of the days, with what each plan's trip is like on them. */
export function flyAll(wrong: Wrong): Record<PlanId, Trip[]> {
  // Whether someone else gets hurt doesn't change what the patient's trip is like.
  const key = `${wrong.breaks} ${wrong.weather}`;
  const before = known.get(key);
  if (before) return before;
  const days = Array.from(weather, (_, day) => fly(day, wrong));
  const all = Object.fromEntries(planIds.map((id) => [id, days.map((day) => day[id])])) as Record<PlanId, Trip[]>;
  known.set(key, all);
  return all;
}
/** Whether the patient misses their limit. */
export const isLate = ({ takes }: Trip) => takes > limits.patient;
/** Whether the next person who gets hurt makes theirs. A pair has to be ready soon enough after the call. */
export const helped = (day: number, { busy }: Trip) => luck(day, 4) * odds.call + spare >= busy;

/** On how many of the days each of the two makes their limit. */
export const sums = (trips: Trip[]) => ({
  days: trips.length,
  inTime: trips.filter((trip) => !isLate(trip)).length,
  helped: trips.filter((trip, day) => helped(day, trip)).length,
});
