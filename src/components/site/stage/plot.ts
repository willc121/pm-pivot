// Turns the mission clock into positions on screen. The live map and the static maps share it.
import { flights, fly, patientAt, sites, type Site } from "./mission";
import type { Spot } from "./terrain/camera";

export type Point = { x: number; y: number };
export type Craft = Point & { angle: number; moving: boolean };
export type Route = { from: Point; to: Point; at: Point; moving: boolean; started: boolean };

const SPREAD = 15;
/** The two Black Hawks fly side by side with the patient between them. */
export const wing = (pair: Craft, side: number, spread = SPREAD): Craft => ({
  ...pair,
  x: pair.x - Math.sin(pair.angle) * spread * side - (side > 0 ? Math.cos(pair.angle) * 5 : 0),
  y: pair.y + Math.cos(pair.angle) * spread * side - (side > 0 ? Math.sin(pair.angle) * 5 : 0),
});

export function plot(now: number, project: (at: Spot) => Point) {
  const site = {} as Record<Site, Point>;
  for (const name of Object.keys(sites) as Site[]) site[name] = project(sites[name].at);

  const routes = flights.map((flight): Route => {
    const f = fly(flight, now);
    return { from: project(f.from), to: project(f.to), at: project(f.at), moving: f.moving, started: f.started };
  });

  const craft = routes.map(({ from, to, at, moving }) => {
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    return { ...at, angle, moving };
  });
  const [pair, transport] = craft;
  return { site, routes, pair, craft: [wing(pair, -1), wing(pair, 1), transport], patient: project(patientAt(now)) };
}
export type Plot = ReturnType<typeof plot>;

export const ARROW = "M10 0L-8 7L-4.5 0L-8 -7Z";
