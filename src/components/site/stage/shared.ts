import type { Room } from "./journey";
import type { Trip } from "./days";
import type { PlanId } from "./plans";

/** What the rest of the page tells the stage. */
export const stage = {
  /** True while an opaque picture covers the terrain, so it doesn't need drawing. */
  covered: false,
  /** The part of MEDEVAC C2 where the plane breaks down. Null on pages without it. */
  decision: null as null | {
    /** It starts where this does, and each of its other stops is `gap` screens further down. */
    el: HTMLElement;
    gap: number;
    rooms: Room[];
    /** The plan on the map, and the time there. */
    plan: PlanId | null;
    now: number;
    /** All of the days at once, at the third stop. */
    crowd: null | { trips: Trip[]; now: number };
  },
};
