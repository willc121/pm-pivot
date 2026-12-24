// The exercise is the public one in Hangar. Places, times and handoffs match
// https://github.com/willc121/hangar/blob/main/projects/medevac/src/scenario.ts
import type { Vec3 } from "./terrain/camera";

const KM_PER_LAT = 60 * 1.852;
const KM_PER_LON = KM_PER_LAT * Math.cos((35.5 * Math.PI) / 180);
const place = (lat: number, lon: number): Vec3 => [(lon - 63.5) * KM_PER_LON, (lat - 34.2) * KM_PER_LAT, 1];

export const sites = {
  pickup: { name: "Pickup", at: place(35.92, 63.95) },
  maymana: { name: "Maymana", at: place(35.93, 64.76) },
  bagram: { name: "Bagram", at: place(34.95, 69.27) },
} as const;
export type Site = keyof typeof sites;

/** Minutes since 0000Z. */
const z = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(2, 4));
export function zulu(minutes: number) {
  const m = Math.floor(minutes + 1e-6);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}${String(m % 60).padStart(2, "0")}Z`;
}

export const times = {
  request: z("0912"),
  launch: z("0918"),
  onScene: z("0938"),
  departScene: z("0943"),
  airfield: z("1003"),
  nextLaunch: z("1040"),
  nextArrival: z("1130"),
  nextReturn: z("1150"),
  hospital: z("1240"),
  /** The moment shown wherever the whole route is one picture. */
  overview: z("1112"),
};

export const flights = [
  {
    base: "maymana",
    via: "pickup",
    depart: times.launch,
    arrive: times.onScene,
    leave: times.departScene,
    end: times.airfield,
  },
  {
    base: "bagram",
    via: "maymana",
    depart: times.nextLaunch,
    arrive: times.nextArrival,
    leave: times.nextReturn,
    end: times.hospital,
  },
] as const;

export const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** Where a flight is, and which leg it is on. */
export function fly(flight: (typeof flights)[number], now: number) {
  const back = now >= flight.leave;
  const from = sites[back ? flight.via : flight.base].at;
  const to = sites[back ? flight.base : flight.via].at;
  const start = back ? flight.leave : flight.depart;
  const stop = back ? flight.end : flight.arrive;
  const fraction = Math.max(0, Math.min(1, (now - start) / (stop - start)));
  return { from, to, at: mix(from, to, fraction), moving: now >= start && now < stop, started: now > flight.depart };
}

const custody = [
  { with: "the medic on the ground", from: 0 },
  { with: "the flight medic", from: times.onScene },
  // Landing at 1003Z is not a handoff. The surgical team accepts after that.
  { with: "the surgical team", from: times.airfield + 0.5 },
  { with: "the C-130 medical crew", from: times.nextReturn },
  { with: "the hospital at Bagram", from: times.hospital },
];
export const patientWith = (now: number) => custody.findLast((c) => c.from <= now + 1e-6)!.with;

export function patientAt(now: number): Vec3 {
  const flight = flights.findLast((f) => now >= f.leave);
  return flight ? fly(flight, now).at : sites.pickup.at;
}

export const steps = [
  { at: times.request, text: "A medic on the ground calls for help. One patient needs surgery." },
  { at: times.launch, text: "Two Black Hawks launch, six minutes after the call." },
  { at: times.onScene, text: "They land. The flight medic takes the patient." },
  { at: times.airfield, text: "They’re back at the airfield. The surgical team still has to accept the patient." },
  { at: times.nextLaunch, text: "The surgical team has the patient. A C-130 plane takes off for the next flight." },
  { at: times.nextArrival, text: "The C-130 lands. The surgical team still has the patient." },
  { at: times.nextReturn, text: "The C-130 crew accepts. Now the patient has moved." },
  { at: times.hospital, text: "It lands at Bagram. The hospital takes the patient." },
] as const;
