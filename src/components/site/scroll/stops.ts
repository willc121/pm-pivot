import { clamp, type Page } from "../frame";
import { glide, type Leg } from "./glide";
import { createPushes } from "./pushes";
import { wayBetween, type Moment } from "./timeline";

/** Faster than this, in pixels per millisecond, it's a flick. It's about a screen every second. */
const FLICK = 1;
/** Going back is quicker, because they've just seen it. */
const BACK = 0.75;
/** This close to a moment, in screens, the page is already there. */
const NEAR = 0.03;
/** The furthest one flick goes through something to read. It's less than a screen, so no line gets past. */
const MOST = 0.85;
/** A mouse wheel that's still rolling clicks more often than this. In milliseconds. */
const ROLL = 350;

/**
 * Stops the wheel at every moment of a page. One flick goes to the next moment, however hard it is, and another flick on the
 * way finishes that quickly and goes on. Slower fingers move the page by hand, and it stays where they leave it.
 */
export function createStops(list: () => Moment[], height: () => number) {
  const pushes = createPushes();
  let page: Page;
  let goal = 0;
  /** Which way it's gliding. It's 0 once something else moves the page. */
  let going = 0;
  let push = -1;
  /** Where this push began, and whether it has become a flick. */
  let from = 0;
  let flicked = false;
  let last = -Infinity;

  const place = () => page.scroll / height();
  const gliding = () => !!going && page.isScrolling === "smooth";
  /** Which moment comes next, or -1. */
  const nextFrom = (at: number, way: number) =>
    way > 0 ? list().findIndex(({ from }) => from > at + NEAR) : list().findLastIndex(({ to }) => to < at - NEAR);
  /** How much there is left to read this way. */
  const unread = (at: number, way: number) => {
    const part = list().find(({ reads, from, to }) => reads && at > from - NEAR && at < to + NEAR);
    return part ? Math.max(0, way > 0 ? part.to - at : at - part.from) : 0;
  };

  function move(to: number, way: number, legs: Leg[]) {
    const how = glide(legs);
    [goal, going] = [to, way];
    page.scrollTo(to * height(), how);
    return how.duration * 1000;
  }

  /** Glides to the next moment after `from`, and returns how long that takes. It's 0 if there isn't one. */
  function go(way: number, from = place()) {
    const legs: Leg[] = [];
    let start = place();
    if (way === going && gliding()) {
      const far = Math.abs(goal - start);
      if (far > 0.002) legs.push({ far, takes: Math.min(0.4, 0.12 + far * 0.25) });
      from = start = goal;
    }
    const moments = list();
    const next = nextFrom(from, way);
    if (next < 0) return 0;
    const [before, after] = way > 0 ? [moments[next - 1], moments[next]] : [moments[next], moments[next + 1]];
    const places = wayBetween(before, after);
    const parts = places.slice(1).map(({ at, takes, still }, i) => ({ from: places[i].at, to: at, takes, still }));
    if (way < 0) parts.reverse();
    for (const { from, to, takes, still } of parts) {
      // Someone who has scrolled partway only has the rest of it left.
      const far = way > 0 ? to - Math.max(from, start) : Math.min(to, start) - from;
      if (far <= 1e-3) continue;
      legs.push({ far, takes: takes * clamp(far / (to - from), still ? 0.1 : 0.4) * (way > 0 || still ? 1 : BACK), still });
    }
    return move(way > 0 ? places.at(-1)!.at : places[0].at, way, legs);
  }

  return {
    /** Takes one wheel event, and returns how much of it is left for the page to scroll. */
    wheel(delta: number, at: number, by: Page) {
      page = by;
      const { id, way, used, meant, trackpad, speed } = pushes.read(delta, at);
      const rolling = !trackpad && at - last < ROLL;
      last = at;
      const now = page.targetScroll / height();
      if (id !== push) [push, flicked, from] = [id, false, now];
      if (used) return 0;
      const flick = speed > FLICK;

      if (gliding()) {
        // Slow fingers wait until it arrives, and so does a mouse wheel that's still rolling. Fingers going back stop it.
        if (rolling || (!flick && (way === going || !meant))) return 0;
        if (!flick) {
          going = 0;
          page.scrollTo(page.scroll, { immediate: true });
          return delta;
        }
      } else {
        going = 0;
        // It creeps a little before it's fast enough to tell. Any further, and that was slow fingers.
        if (flick && !flicked && Math.abs(now - from) > 0.15) from = now;
        flicked ||= flick;
        if (!flicked) return delta;
        if (unread(from, way) > NEAR) {
          const left = Math.min(unread(now, way), MOST - Math.abs(now - from)) * height();
          if (Math.abs(delta) < left) return delta;
          pushes.use(at, 500);
          return way * Math.max(0, left);
        }
      }
      const lasts = going ? go(way) : go(way, from);
      if (!lasts) return delta;
      pushes.use(at, lasts);
      return 0;
    },
    /** Goes one step, for the keyboard. `held` is a key that's being held down. Returns false if there's nowhere to go. */
    step(way: number, by: Page, held: boolean) {
      page = by;
      const moving = way === going && gliding();
      if (moving && held) return true;
      const now = moving ? goal : place();
      const far = Math.min(unread(now, way), MOST);
      return far > NEAR ? move(now + way * far, way, [{ far, takes: 0.6 }]) > 0 : go(way) > 0;
    },
    /** Follows a link to the next moment, in pixels from the top. Returns false if it goes anywhere else. */
    reach(top: number, by: Page) {
      page = by;
      const way = Math.sign(top - page.scroll);
      const next = list()[nextFrom(place(), way)];
      if (next && Math.abs(next.at * height() - top) < 2) return go(way) > 0;
      going = 0;
      return false;
    },
    forget: pushes.forget,
  };
}
