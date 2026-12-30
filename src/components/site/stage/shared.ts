import type { Room } from "./journey";
import type { PlanId } from "./plans";

/** What the rest of the page tells the stage. */
export const stage = {
  /** True while an opaque picture covers the terrain, so it doesn't need drawing. */
  covered: false,
  /** The part of MEDEVAC C2 where the plane breaks down. Null on pages without it. */
  decision: null as null | {
    /** It starts where this does, and its second stop is `gap` screens further down. */
    el: HTMLElement;
    gap: number;
    rooms: [Room, Room];
    /** The plan on the map, and the time there. */
    plan: PlanId | null;
    now: number;
  },
};
