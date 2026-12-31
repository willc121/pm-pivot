// All three plans on every real day of weather. Nothing here is picked at random, so everyone gets the same days.
import { weather } from "../../../content/days";
import { times } from "./mission";
import { asked, lengthOf, planIds, plans, places, straight, type Craft, type Leg, type PlanId } from "./plans";

/** How long each kind of delay can get, in minutes. The visitor sets these, and every day gets its own part of each. */
export type Delays = { repair: number; weather: number; detour: number };
export type DelayId = keyof Delays;
/** How far each slider goes, how much it moves at once, and where it goes by itself. In minutes. */
export const sliders: Record<DelayId, { most: number; step: number; start: number }> = {
  repair: { most: 240, step: 15, start: 120 },
  weather: { most: 180, step: 15, start: 120 },
  detour: { most: 90, step: 5, start: 30 },
};
export const delayIds = Object.keys(sliders) as DelayId[];
export const none: Delays = { repair: 0, weather: 0, detour: 0 };
export const start: Delays = { repair: sliders.repair.start, weather: sliders.weather.start, detour: sliders.detour.start };

/** How long each of them has. In minutes. */
export const limits = {
  /** The surgeon wants this patient at Bagram by then. It counts from when the plane breaks down, and it's part of the exercise. */
  patient: 300,
  /** From the call to surgery. That's the Army's limit for someone like the next person: ATP 4-02.2, table 2-1. */
  next: 60,
};
/** The weather limits are in scripts/medevac-days.mjs. These are the rest. */
export const odds = {
  /** How often a Black Hawk lands needing a repair. In fiscal 2020, 12.5% of the Air Force's HH-60G flights did. */
  broken: 1 / 8,
  /** Someone else gets hurt within this long after takeoff, and any minute is as likely. A guess. In minutes. */
  call: 360,
};
/** What the crews do when things go wrong, with only what they know by then. In minutes. */
const rules = {
  /** The second pair takes the patient if it can leave within this long after the first one could. Otherwise the first one flies on. */
  close: 20,
  /** They wait for the plane if it's already in the air and gets the patient there at least this much sooner. */
  sooner: 15,
};
/** They only fly in pairs, so one that needs a repair keeps both of them on the ground. */
const PAIR = 1 - (1 - odds.broken) ** 2;
/** In the mission above it took this long from the call to surgery. What's left of the limit is how long the next person can wait for a pair. */
export const spare = limits.next - (times.airfield - times.request);

/**
 * Each day's own part of everything that can happen, from 0 to 1. It's the same whatever the sliders say, so moving one moves every day
 * a little and never shuffles them. They're spread evenly (https://en.wikipedia.org/wiki/Halton_sequence). With real luck, the numbers
 * would depend on who's asking.
 */
const chances = ["repair", "weather", "ours", "theirs", "way", "back", "home", "coming", "going", "call"] as const;
const PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29];
function spread(at: number, prime: number) {
  let [sum, size] = [0, 1];
  for (let left = at; left; left = Math.floor(left / prime)) {
    size /= prime;
    sum += size * (left % prime);
  }
  return sum;
}
const days = Array.from(weather, (flags, day) => {
  const [mazar, leaving, arriving, pass] = [8, 4, 2, 1].map((bit) => (parseInt(flags, 16) & bit) > 0);
  const luck = Object.fromEntries(chances.map((what, i) => [what, spread(day + 20, PRIMES[i])]));
  return {
    luck: luck as Record<(typeof chances)[number], number>,
    /** Whether they could fly to Mazar-e-Sharif from Maymana, to there from Bagram, and from there to Bagram. */
    open: { north: mazar, out: mazar && pass && leaving, back: pass && arriving },
  };
});

const [coming, going] = plans.wait.flights.plane;
const [north, over] = plans.there.flights.pair;
const [theirs, met] = plans.halfway.flights.second;
const long = ({ leaves, lands }: Leg) => lands - leaves;
/** The plane's way from Mazar-e-Sharif. */
export const pickup = [places.mazar.at, places.bagram.at];
/** How long everything takes if all goes well. In minutes. */
const usual = {
  plane: long(going),
  load: going.leaves - coming.lands,
  up: long(north),
  pass: long(over),
  fuel: over.leaves - north.lands,
  swap: met.leaves - north.lands,
  /** The plane to Mazar-e-Sharif, or back from there, at the speed it has to Maymana. */
  hop: Math.round((long(going) * lengthOf(pickup)) / lengthOf(straight)),
};

export type Trip = {
  /** Who flies the patient to Bagram. */
  by: Craft;
  /** When the Black Hawks leave Maymana with the patient. It's null if the plane comes for them there. */
  out: number | null;
  /** When the flight to Bagram leaves. */
  leaves: number;
  /** How many minutes after the plane broke down they reach the hospital. */
  takes: number;
  /** How many minutes after they were supposed to leave a pair is ready at Maymana again. */
  busy: number;
};
/** The patient's flights. */
export const legsOf = ({ by, out, leaves, takes }: Trip): Leg[] => {
  const last = { way: by !== "plane" ? over.way : out === null ? straight : pickup, leaves, lands: asked + takes };
  return out === null ? [last] : [{ way: north.way, leaves: out, lands: out + usual.up }, last];
};

/**
 * How each plan goes on one of the days. Bad weather holds a flight until it was supposed to leave, and then for as long as it takes that
 * day. Flights back to Maymana don't have to wait for it.
 */
function fly({ luck, open }: (typeof days)[number], { repair, weather, detour }: Delays): Record<PlanId, Trip> {
  const { plane, load, up, pass, fuel, swap, hop } = usual;
  const fix = (chance: number) => (chance < PAIR ? (chance / PAIR) * repair : 0);
  const hold = luck.weather * weather;
  const fixed = coming.leaves + luck.repair * repair;

  const boarded = fixed + plane + load;
  const waited: Trip = { by: "plane", out: null, leaves: boarded, takes: boarded + plane - asked, busy: 0 };
  const out = north.leaves + (open.north ? 0 : hold);
  // The plane is on its way before they can leave, so they stay.
  if (out > north.leaves && fixed <= out) return { wait: waited, there: waited, halfway: waited };

  /** When each pair is at Mazar-e-Sharif, and when it's refueled and working. */
  const [first, second] = [out + up, theirs.leaves + (open.out ? 0 : hold) + pass + luck.coming * detour];
  const [able, able2] = [first + fuel + fix(luck.ours), second + fuel + fix(luck.theirs)];
  /** When the way from there to Bagram opens. It's one moment for both of them. */
  const opens = hold && !open.back ? over.leaves + hold : 0;
  /** When the plane lands there, when it has the patient on board, and whether that's better than leaving at some time. */
  const picks = Math.max(fixed + hop, first);
  const picked = picks + load;
  const better = (leaves: number) => fixed <= leaves && picked + hop + rules.sooner <= leaves + pass;
  /** `home` is when a pair leaves Mazar-e-Sharif for Maymana. */
  const trip = (by: Craft, leaves: number, lands: number, home: number): Trip => ({
    by,
    out,
    leaves,
    takes: lands - asked,
    busy: home + up + fuel + fix(luck.home) - north.leaves,
  });

  const goes = Math.max(able, opens);
  const lands = goes + pass + luck.way * detour;
  /** They come back over the mountains, and need fuel on both sides. */
  const returns = lands + fuel + pass + luck.back * detour + fuel;
  const there = better(goes) ? trip("plane", picked, picked + hop, Math.max(able, picked)) : trip("pair", goes, lands, returns);

  // They hand over the patient while the first pair refuels. If the second one needs a repair, that comes first.
  const handed = Math.max(Math.max(first, second) + swap, fix(luck.theirs) ? able2 : 0);
  const goes2 = Math.max(handed, able2, opens);
  const taken = goes2 <= goes + rules.close;
  const free = Math.max(able, handed);
  if (better(taken ? goes2 : goes)) {
    // Whichever pair is done with the patient first goes to Maymana.
    const home = taken && handed <= picks ? Math.min(free, Math.max(able2, picked)) : Math.min(Math.max(able, picked), able2);
    return { wait: waited, there, halfway: trip("plane", picked, picked + hop, home) };
  }
  const halfway = taken
    ? trip("second", goes2, goes2 + pass + luck.going * detour, free)
    : trip("pair", goes, lands, Math.min(returns, able2));
  return { wait: waited, there, halfway };
}

/** All of the days, with what each plan's trip is like on them. */
export function flyAll(delays: Delays): Record<PlanId, Trip[]> {
  const all: Record<PlanId, Trip[]> = { wait: [], there: [], halfway: [] };
  for (const day of days) {
    const trips = fly(day, delays);
    for (const id of planIds) all[id].push(trips[id]);
  }
  return all;
}
/** Whether the patient misses their limit. */
export const isLate = ({ takes }: Trip) => takes > limits.patient;
/** Whether the next person who gets hurt makes theirs. A pair has to be at Maymana still, or ready again soon enough after the call. */
export const helped = (day: number, { out, busy }: Trip) => {
  const call = days[day].luck.call * odds.call;
  return out === null || call < out - north.leaves || call + spare >= busy;
};

/** On how many of the days each of the two makes their limit. */
export function sums(trips: Trip[]) {
  let [inTime, ready] = [0, 0];
  trips.forEach((trip, day) => {
    if (!isLate(trip)) inTime++;
    if (helped(day, trip)) ready++;
  });
  return { days: trips.length, inTime, helped: ready };
}
export type Sums = Record<PlanId, ReturnType<typeof sums>>;
export const sumsOf = (all: Record<PlanId, Trip[]>): Sums => ({
  wait: sums(all.wait),
  there: sums(all.there),
  halfway: sums(all.halfway),
});

/**
 * The plan that gets this patient there in time on the most days. If others are within two in a hundred, it's the one that leaves the most
 * for the next person.
 */
export function bestOf(all: Sums): PlanId {
  const most = Math.max(...planIds.map((id) => all[id].inTime));
  const close = planIds.filter((id) => all[id].inTime >= most - 0.02 * weather.length);
  return close.reduce((best, id) => (all[id].helped > all[best].helped ? id : best));
}
/**
 * The last place the first slider can stop where waiting is still the best plan. After that it never is. It's the same wherever the
 * other two are, and a test makes sure of that.
 */
export const turnsAt = (() => {
  let repair = 0;
  while (bestOf(sumsOf(flyAll({ ...none, repair: repair + sliders.repair.step }))) === "wait") repair += sliders.repair.step;
  return repair;
})();
