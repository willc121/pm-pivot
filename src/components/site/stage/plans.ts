// What to do when the plane coming for the patient needs a two-hour repair. The words are in content/medevac.ts.
import { mix, place, sites, times, z } from "./mission";
import type { Spot } from "./terrain/camera";

export const places = { ...sites, mazar: { name: "Mazar-e-Sharif", at: place(36.707, 67.21) } } as const;
export type Place = keyof typeof places;
const { maymana, mazar, bagram } = places;

/** The plane flies straight. The mountains there are too high for Black Hawks, so they go north for fuel and over the Salang Pass. */
export const straight = [maymana.at, bagram.at];
export const north = [maymana.at, mazar.at];
export const pass = [mazar.at, place(35.95, 68.7), place(35.315, 69.035), bagram.at];
export const back = (way: Spot[]) => [...way].reverse();

export type Leg = { way: Spot[]; leaves: number; lands: number };
const leg = (way: Spot[], leaves: string, lands: string): Leg => ({ way, leaves: z(leaves), lands: z(lands) });

/** The C-130, the two Black Hawks at Maymana, and two more at Bagram. */
export type Craft = "plane" | "pair" | "second";
export type Plan = {
  flights: Partial<Record<Craft, Leg[]>>;
  /** When the two at Maymana are back and refueled. */
  ready?: number;
  /** Who has the patient, from when, and what they're flying. The hospital comes last. */
  custody: { with: string; from: number; on?: Craft }[];
};
const surgeons = { with: "the surgical team", from: 0 };
const medic = { with: "the flight medic", from: z("1135"), on: "pair" } as const;
const hospital = (from: string) => ({ with: "the hospital at Bagram", from: z(from) });

export const plans = {
  wait: {
    flights: { plane: [leg(back(straight), "1240", "1330"), leg(straight, "1350", "1440")] },
    custody: [surgeons, { with: "the C-130 medical crew", from: z("1350"), on: "plane" }, hospital("1440")],
  },
  there: {
    flights: {
      pair: [
        leg(north, "1135", "1240"),
        leg(pass, "1300", "1417"),
        leg(back(pass), "1437", "1554"),
        leg(back(north), "1614", "1719"),
      ],
    },
    ready: z("1739"),
    custody: [surgeons, medic, hospital("1417")],
  },
  halfway: {
    flights: {
      pair: [leg(north, "1135", "1240"), leg(back(north), "1300", "1405")],
      second: [leg(back(pass), "1100", "1217"), leg(pass, "1250", "1407")],
    },
    ready: z("1425"),
    custody: [
      surgeons,
      medic,
      { with: "the second crew’s flight medic", from: z("1250"), on: "second" },
      hospital("1407"),
    ],
  },
} satisfies Record<string, Plan>;
export type PlanId = keyof typeof plans;
export const planIds = Object.keys(plans) as PlanId[];
const planOf = (id: PlanId): Plan => plans[id];

/** When the plane breaks down. It would have taken off right then. */
export const asked = times.nextLaunch;
export const arrives = (id: PlanId) => planOf(id).custody.at(-1)!.from;
export const ends = (id: PlanId) => Math.max(arrives(id), planOf(id).ready ?? 0);
export const holder = (id: PlanId | null, now: number) =>
  (id ? planOf(id).custody.findLast(({ from }) => from <= now + 1e-6)! : surgeons).with;

/** What a plan costs, in minutes, as far as it has come. Both numbers stop at their last one. */
export function costs(id: PlanId, now = Infinity) {
  const { flights, ready } = planOf(id);
  const left = flights.pair?.[0].leaves;
  return {
    /** Until the patient reaches the hospital. */
    hospital: Math.max(0, Math.min(now, arrives(id)) - asked),
    /** How long nobody else near Maymana can get a helicopter. */
    busy: left && ready ? Math.max(0, Math.min(now, ready) - left) : 0,
  };
}
export const handoffs = (id: PlanId) => (planOf(id).custody.length - 1) as 2 | 3;

export const write = (minutes: number) => {
  const [h, m] = [Math.floor(minutes / 60), Math.floor(minutes % 60)];
  return h ? `${h} h ${String(m).padStart(2, "0")} min` : `${m} min`;
};
/** The same for a screen reader. */
export const say = (minutes: number) => {
  const [h, m] = [Math.floor(minutes / 60), Math.floor(minutes % 60)];
  const count = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`;
  return [h && count(h, "hour"), (m || !h) && count(m, "minute")].filter(Boolean).join(" ");
};

const far = (a: Spot, b: Spot) => Math.hypot(b[0] - a[0], b[1] - a[1]);
/** How long a way is, in kilometers. */
export const lengthOf = (way: Spot[]) => way.slice(1).reduce((sum, to, i) => sum + far(way[i], to), 0);
/** The first `part` of a way, from 0 to 1. Its last point is how far that is. */
export function cut(way: Spot[], part: number): Spot[] {
  let left = lengthOf(way) * Math.max(0, Math.min(1, part));
  const done: Spot[] = [way[0]];
  for (let i = 1; i < way.length && left > 0; i++) {
    const step = far(way[i - 1], way[i]);
    done.push(left >= step ? way[i] : mix(way[i - 1], way[i], left / step));
    left -= step;
  }
  return done;
}

/** Where an aircraft is, which way it's going, and everywhere it has been. */
export function track(legs: Leg[], now: number) {
  const on = Math.max(0, legs.findLastIndex(({ leaves }) => now >= leaves));
  const { way, leaves, lands } = legs[on];
  const part = Math.max(0, Math.min(1, (now - leaves) / (lands - leaves)));
  const flown = cut(way, part);
  return {
    at: flown.at(-1)!,
    // It starts to turn a little before a bend, and it's done a little after.
    from: cut(way, part - 0.04).at(-1)!,
    to: cut(way, part + 0.04).at(-1)!,
    flown: [...legs.slice(0, on).map((leg) => leg.way), ...(part ? [flown] : [])],
  };
}
