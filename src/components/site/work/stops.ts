import type { Page } from "../frame";
import { list, listLength, showing } from "../stage/journey";
import { createPushes } from "../scroll/pushes";

/** From one project to the next, and from the opening to the list with its sunset on the way. In seconds. */
const STEP = 0.5;
const LONGEST = 1.1;
/** Faster than this, in pixels per millisecond, it's a flick. It's about a screen every second. */
const FLICK = 1;
/** Past the sunset, where the list comes in by itself. In screens, like every position here. */
const NIGHT = 0.6;
/** This close to a part of the page, it's already there. */
const NEAR = 0.03;
/** Browsers round every position, so where the page rests can be off by this much. It's a few pixels. */
const SLACK = 0.005;
/** A mouse wheel that's still rolling clicks more often than this. In milliseconds. */
const ROLL = 350;
const easing = (t: number) => 1 - (1 - t) ** 3;

type List = {
  count: number;
  /** One screen, in pixels. */
  height: () => number;
  /** Which project is up, and a way to pick another. */
  shown: () => number;
  pick: (index: number) => void;
  /** Where each part after the list is. */
  after: () => number[];
};

/**
 * Stops the wheel at every project in the pinned list, and then at every part after it. One push moves one step, however
 * hard it is, and the first one from the opening lands on the first project. Slow fingers still move the opening and the
 * parts by hand. The keyboard goes one step at a time too. The projects' own pages have other stops, in scroll/stops.ts.
 */
export function createStops({ count, height, shown, pick, after }: List) {
  const pushes = createPushes();
  const first = showing(0);
  /** Where the list lets go of the screen. The last project is up well before that, and stays put until then. */
  const end = list.pin + listLength(count);
  let page: Page | null = null;
  let goal = 0;
  /** Which project that is, and when it gets there. */
  let aim = 0;
  let until = 0;
  let push = -1;
  /** Where the push began. */
  let from = 0;
  let last = -Infinity;
  let timer = 0;

  /** Glides somewhere, and returns how long that takes. */
  function glide(to: number) {
    goal = to * height();
    const far = Math.abs(goal - page!.scroll) / height();
    const duration = Math.min(LONGEST, STEP + Math.max(0, far - 0.6) * 1.2);
    page!.scrollTo(goal, { duration, easing });
    until = performance.now() + duration * 1000;
    return duration * 1000;
  }
  function open(index: number, at = showing(index)) {
    pick(index);
    aim = index;
    return glide(at);
  }

  /** Glides to the next part after the list, or back to the last project. Returns 0 if there's nothing further that way. */
  function pass(way: number, from: number) {
    const next = way > 0 ? after().find((at) => at > from + NEAR) : after().findLast((at) => at < from - NEAR);
    if (next === undefined) return way < 0 ? open(count - 1, end) : 0;
    letGo();
    return glide(next);
  }
  /** Nothing moves until the list lets go of the screen, so whatever leaves it starts from there. */
  function letGo() {
    if (page!.targetScroll < (end - SLACK) * height()) page!.scrollTo(end * height(), { immediate: true });
  }

  const gliding = () => performance.now() < until && page!.isScrolling === "smooth";
  /** Whether it's on its way to a project. */
  const moving = () => !!page && page.isScrolling === "smooth" && Math.abs(page.targetScroll - goal) < 2;

  return {
    /** Takes one wheel event. Returns false to let the page scroll. */
    take(delta: number, at: number, by: Page) {
      page = by;
      window.clearTimeout(timer);
      const { id, way, used, meant, trackpad, speed } = pushes.read(delta, at);
      const now = page.targetScroll / height();
      const rolling = !trackpad && at - last < ROLL;
      last = at;
      // Another push while it glides past the list goes on from where that ends.
      const passing = now > end && gliding();
      if (id !== push) [push, from] = [id, passing ? goal / height() : now];
      if (used) return true;
      const flick = speed > FLICK;
      if (passing && (rolling || !flick)) return true;

      const inside = from > first - 0.07 && from <= end + SLACK;
      const next = shown() + way;
      if (inside && next >= 0 && next < count) {
        if (meant) pushes.use(at, open(next));
        return true;
      }
      const to = now + delta / height();
      if (from > end || (inside && way > 0)) {
        if (inside && !meant) return true;
        if (flick || (way < 0 && to <= end)) {
          // A flick creeps a little before it's fast enough to tell. Any further, and that was slow fingers.
          const lasts = pass(way, passing || Math.abs(now - from) < 0.15 ? from : now);
          if (lasts) pushes.use(at, lasts);
          return lasts > 0;
        }
        if (inside) {
          letGo();
          from = end;
        }
        return false;
      }
      if (from <= first && way > 0 && (flick || to > NIGHT)) {
        pushes.use(at, open(0));
        return true;
      }
      // From the first project, or from the opening.
      if (way < 0) {
        if (flick) {
          pushes.use(at, glide(0));
          return true;
        }
        // The list goes all the way out, or it comes back.
        timer = window.setTimeout(() => {
          const stopped = page!.targetScroll / height();
          if (stopped > list.shown && stopped < first) open(0);
        }, 200);
      }
      return false;
    },
    /** Goes one step, for the keyboard. Returns false where the browser does it better. */
    step(way: number, by: Page, held: boolean) {
      page = by;
      window.clearTimeout(timer);
      const busy = gliding();
      if (busy && held) return true;
      const now = (busy ? goal : page.scroll) / height();
      if (now < first - 0.02) {
        if (way > 0) open(0);
        else if (now > 0) glide(0);
        else return false;
        return true;
      }
      if (now > end + SLACK) return pass(way, now) > 0;
      const next = (busy ? aim : shown()) + way;
      if (next < 0) glide(0);
      else if (next < count) open(next);
      else return pass(way, now) > 0;
      return true;
    },
    forget: pushes.forget,
    moving,
    leave: () => window.clearTimeout(timer),
  };
}
