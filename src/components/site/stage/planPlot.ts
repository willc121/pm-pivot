// Turns a plan and the time into positions on screen. The live map and the still one share it.
import { mix } from "./mission";
import { back, north, pass, places, plans, straight, track, type Craft, type Leg, type Place, type Plan, type PlanId } from "./plans";
import { wing, type Point } from "./plot";
import type { Spot } from "./terrain/camera";

export const placeIds = Object.keys(places) as Place[];
const never = { leaves: 1e6, lands: 2e6 };
/** Where everyone waits when the plan has nothing for them to do. */
const waits: Record<Craft, Leg[]> = {
  plane: [{ way: back(straight), ...never }],
  pair: [{ way: north, ...never }],
  second: [{ way: back(pass), ...never }],
};
/**
 * Aircraft wait beside a place, on the side given here, so there's room for two and for the patient in the middle. At the fuel
 * stop that's only for when they meet.
 */
const beside: { place: Place; who: Craft; side: Spot; plan?: PlanId }[] = [
  { place: "maymana", who: "pair", side: places.pickup.at },
  { place: "maymana", who: "plane", side: places.bagram.at },
  { place: "mazar", who: "pair", side: north[0], plan: "halfway" },
  { place: "mazar", who: "second", side: pass[1], plan: "halfway" },
];
/** How long it takes to carry the patient over, in minutes. */
const CARRY = 10;
const ease = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

export const plotWays = (ways: Spot[][], project: (at: Spot) => Point) =>
  ways.flatMap((way) => way.map(project).map(({ x, y }, i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`)).join("");

/** `apart` is how far two Black Hawks fly from the middle between them, in pixels. */
export function plotPlan(id: PlanId | null, now: number, project: (at: Spot) => Point, apart = 15) {
  const { flights, custody }: Plan = id ? plans[id] : { flights: {}, custody: [{ with: "", from: 0 }] };
  const site = {} as Record<Place, Point>;
  for (const place of placeIds) site[place] = project(places[place].at);

  const flown: Spot[][] = [];
  const fly = (who: Craft) => {
    const { at, from, to, flown: been } = track(flights[who] ?? waits[who], now);
    flown.push(...been);
    const [a, b, spot] = [project(from), project(to), project(at)];
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    for (const { place, who: whose, side, plan } of beside) {
      if (whose !== who || (plan && plan !== id)) continue;
      const [middle, toward] = [site[place], project(side)];
      const step = apart * 1.4;
      const near = 1 - ease(Math.hypot(spot.x - middle.x, spot.y - middle.y) / (step * 3));
      const long = Math.hypot(toward.x - middle.x, toward.y - middle.y);
      spot.x += ((toward.x - middle.x) / long) * step * near;
      spot.y += ((toward.y - middle.y) / long) * step * near;
    }
    return { ...spot, angle, moving: false };
  };
  const [plane, pair, second] = [fly("plane"), fly("pair"), fly("second")];

  const spots = { plane, pair, second };
  const held = custody.findLastIndex(({ from }) => from <= now + 1e-6);
  const keeper = (i: number): Point => {
    const { on } = custody[i];
    return on ? spots[on] : i ? site.bagram : site.maymana;
  };
  const next = custody[held + 1];
  // At Bagram they carry the patient in after landing, right where they stand.
  const carried = next?.on ? ease(1 - (next.from - now) / CARRY) : 0;
  const [a, b] = [keeper(held), keeper(carried ? held + 1 : held)];
  const [x, y] = mix([a.x, a.y], [b.x, b.y], carried);

  return {
    site,
    /** The leg from the pickup, which they've already flown. */
    before: plotWays([[places.pickup.at, places.maymana.at]], project),
    planned: plotWays(!id || id === "wait" ? [straight] : [north, pass], project),
    flown: plotWays(flown, project),
    craft: {
      plane: [plane],
      pair: [wing(pair, -1, apart), wing(pair, 1, apart)],
      second: [wing(second, -1, apart), wing(second, 1, apart)],
    },
    lead: spots,
    /** Who's on the map. The plane stays out of the plans that don't need it. */
    here: { plane: !id || id === "wait", pair: true, second: id === "halfway" } as Record<Craft, boolean>,
    patient: { x, y },
  };
}
