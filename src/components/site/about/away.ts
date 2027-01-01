type Place = { latitude: number; longitude: number };

/** The center of the city, and never anywhere closer to him. */
const SEATTLE: Place = { latitude: 47.6062, longitude: -122.3321 };
const MIT: Place = { latitude: 42.3601, longitude: -71.0942 };
/** The Earth's radius, in kilometers. */
const EARTH = 6371.0088;
const MILE = 1.609344;
/** How tall Oliver Smoot was, in kilometers. */
const SMOOT = 0.0017018;
/** Close enough to be a neighbor, in miles. */
const NEAR = 25;

export const units = ["miles", "kilometers", "smoots"] as const;
export type Unit = (typeof units)[number];

function between(a: Place, b: Place) {
  const [from, to, across] = [a.latitude, b.latitude, b.longitude - a.longitude].map((degrees) => (degrees * Math.PI) / 180);
  const h = Math.sin((to - from) / 2) ** 2 + Math.cos(from) * Math.cos(to) * Math.sin(across / 2) ** 2;
  return 2 * EARTH * Math.asin(Math.sqrt(Math.min(1, h)));
}

/**
 * Kilometers to Seattle, to the nearest tenth. Any rounder, and the smoots can be off by a thousand. Null for nowhere, and
 * for 0, 0, which is open sea and usually means nobody knows.
 */
export function toSeattle(from: Place) {
  const { latitude, longitude } = from;
  if (!(Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180) || (!latitude && !longitude)) return null;
  return Math.round(between(from, SEATTLE) * 10) / 10;
}

/** What to show when nobody knows where the visitor is. */
const FROM_MIT = between(MIT, SEATTLE);

/** A giant 0 looks broken, so the closest anyone gets is 1. */
const whole = (amount: number) => Math.max(1, Math.round(amount));
/** Smoots only go to the nearest thousand, because this is a guess. */
const amounts: Record<Unit, (kilometers: number) => number> = {
  miles: (kilometers) => whole(kilometers / MILE),
  kilometers: whole,
  smoots: (kilometers) => whole(kilometers / SMOOT / 1000) * 1000,
};
/** The words that are a link, and where it goes. */
export const lookup = { words: "look it up", href: "https://en.wikipedia.org/wiki/Smoot" };
const SMOOTS = `A smoot is a humorous unit of length equal to 5 feet 7 inches, named after MIT student Oliver R. Smoot (${lookup.words}).`;

/** The big number, and what it says under it. `kilometers` is null when nobody knows. */
export function tell(kilometers: number | null, unit: Unit) {
  const known = kilometers !== null;
  const away = known ? kilometers : FROM_MIT;
  const amount = amounts[unit](away);
  const name = amount === 1 ? unit.slice(0, -1) : unit;
  const line = known ? `${name} from you to me in Seattle.` : `${name} from MIT to Seattle, where I live now.`;
  const more = unit === "smoots" ? SMOOTS : known && away / MILE <= NEAR ? "We’re practically neighbors." : "";
  return { amount, words: more ? `${line} ${more}` : line };
}

export const write = (amount: number) => Math.round(amount).toLocaleString("en-US");
