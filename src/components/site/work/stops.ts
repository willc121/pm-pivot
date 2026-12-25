import type { Page } from "../frame";
import { list, listLength, showing } from "../stage/journey";
import { createPushes } from "./pushes";

/** From one project to the next, and from the opening to the list with its sunset on the way. In seconds. */
const STEP = 0.5;
const LONGEST = 1.1;
/** Faster than this, in pixels per millisecond, it's a flick. It's about a screen every second. */
const FLICK = 1;
/** Past the sunset, where the list comes in by itself. In screens, like every position here. */
const NIGHT = 0.6;
const easing = (t: number) => 1 - (1 - t) ** 3;

type List = {
  count: number;
  /** One screen, in pixels. */
  height: () => number;
  /** Which project is up, and a way to pick another. */
  shown: () => number;
  pick: (index: number) => void;
};

/**
 * Stops the wheel at every project in the pinned list. One push moves one project, however hard it is, and the first one
 * from the opening lands on the first project. The opening itself still follows slow fingers, so the sun sets as they move.
 */
export function createStops({ count, height, shown, pick }: List) {
  const pushes = createPushes();
  const first = showing(0);
  /** Where the list lets go of the screen. The last project is up well before that, and stays put until then. */
  const end = list.pin + listLength(count);
  let page: Page | null = null;
  let goal = 0;
  let push = -1;
  /** Where the push began. */
  let from = 0;
  let timer = 0;

  /** Glides somewhere, and returns how long that takes. */
  function glide(to: number) {
    goal = to * height();
    const far = Math.abs(goal - page!.scroll) / height();
    const duration = Math.min(LONGEST, STEP + Math.max(0, far - 0.6) * 1.2);
    page!.scrollTo(goal, { duration, easing });
    return duration * 1000;
  }
  function open(index: number, at = showing(index)) {
    pick(index);
    return glide(at);
  }

  return {
    /** Takes one wheel event. Returns false to let the page scroll. */
    take(delta: number, at: number, by: Page) {
      page = by;
      window.clearTimeout(timer);
      const { id, way, used, meant, speed } = pushes.read(delta, at);
      const now = page.targetScroll / height();
      if (id !== push) [push, from] = [id, now];
      if (used) return true;

      const inside = from > first - 0.07 && from <= end + 0.001;
      const next = shown() + way;
      if (inside && next >= 0 && next < count) {
        if (meant) pushes.use(at, open(next));
        return true;
      }
      const to = now + delta / height();
      if (inside && way > 0) {
        if (!meant) return true;
        // Nothing moves until the list lets go, so it leaves from there.
        if (now < end) page.scrollTo(end * height(), { immediate: true });
        return false;
      }
      if (from > end && way < 0 && to <= end) {
        pushes.use(at, open(count - 1, end));
        return true;
      }
      if (from <= first && way > 0 && (speed > FLICK || to > NIGHT)) {
        pushes.use(at, open(0));
        return true;
      }
      if (now <= first && way < 0) {
        if (speed > FLICK) {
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
    /** Whether it's on its way to a project. */
    moving: () => !!page && page.isScrolling === "smooth" && Math.abs(page.targetScroll - goal) < 2,
    leave: () => window.clearTimeout(timer),
  };
}
