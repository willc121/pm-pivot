/**
 * Tells one push of a trackpad or a wheel from the next. After the fingers lift, a trackpad keeps sending movement for a
 * second or more, and nothing in the event says so. It only ever slows down, though, so its speed gives it away. The
 * numbers come from recordings of real trackpads and mice: github.com/xiel/wheel-gestures/tree/master/src/test/fixtures
 */

/** After this long with nothing, any movement is a new push. In milliseconds, like every time here. */
export const QUIET = 150;
/** Single events jump around, so the speed is averaged over about this long. */
const SMOOTH = 40;
/** Leftover movement keeps less than two thirds of its speed over this long. Fingers that are still moving keep more. */
const LOOK_BACK = 250;
const KEEPS = 0.78;
/** Slower than this, in pixels per millisecond, there's too little to tell. */
const SLOWEST = 0.1;
/** Trackpads report at least this often. A mouse wheel's clicks are further apart, and too uneven to compare. */
const OFTEN = 30;
/** Events closer together than this are one movement. When something holds them up, several come at once. */
const TOGETHER = 3;
/** Less movement than this, in pixels, can be fingers coming to rest. */
const MEANT = 30;

export type Push = {
  /** Counts up. A new number means a new push. */
  id: number;
  /** Which way, 1 or -1. */
  way: number;
  /** It has done its one thing, so the rest of it doesn't count. */
  used: boolean;
  /** It has gone far enough to be on purpose. */
  meant: boolean;
  /** It's certainly a trackpad. The clicks of a mouse wheel never come that quickly. */
  trackpad: boolean;
  /** In pixels per millisecond. */
  speed: number;
};

export function createPushes() {
  let id = 0;
  let way = 0;
  let last = -Infinity;
  let moved = 0;
  let speed = 0;
  let peak = 0;
  /** The slowest it has been since its peak. */
  let low = 0;
  /** How many events in a row came quickly, and how many of those were faster than what's left of a flick can be. */
  let often = 0;
  let rising = 0;
  let trackpad = false;
  let past: { at: number; speed: number }[] = [];
  /** How things were before the latest movement, in case more of it comes. */
  let before = { at: 0, distance: 0, speed, peak, low, often, rising };
  let used = false;
  /** Until then, fingers that never stop are still the same push. */
  let busy = 0;

  return {
    /** Takes in one wheel event. */
    read(delta: number, at: number): Push {
      const turned = Math.sign(delta) !== way;
      const more = !turned && at - last < TOGETHER;
      let distance = Math.abs(delta);
      moved += distance;
      if (more) {
        distance += before.distance;
        ({ speed, peak, low, often, rising } = before);
        past.pop();
      }
      const since = at - last;
      // The page can freeze in the middle of a push. Then one event has everything it missed, so it carries on at about the
      // same speed. After real silence, the first event only has a little.
      const missed = trackpad && speed > SLOWEST && distance / since > speed * 0.25;
      const quiet = !more && since > QUIET && !missed;
      if (quiet || turned) {
        speed = peak = often = 0;
        trackpad = false;
        past = [];
        // Slow clicks of a mouse wheel add up.
        if (used || turned || since > 1000) moved = distance;
        used = false;
        id++;
      }
      way = Math.sign(delta);
      // A busy page gets several events' worth of movement in one, so what counts is how far it went in how long.
      const from = more ? before.at : quiet || turned ? at - 16 : last;
      const took = Math.max(1, at - from);
      const pace = distance / took;
      before = { at: from, distance, speed, peak, low, often, rising };
      // Fingers coming down on a trackpad stop what was left of the last flick at once, and then they've barely moved.
      if (took > OFTEN && distance < speed * 4) speed = pace;
      speed += (pace - speed) * (1 - Math.exp(-took / SMOOTH));
      often = took <= OFTEN ? often + 1 : 0;
      trackpad ||= often > 1;
      last = at;

      if (speed > peak) peak = low = speed;
      low = Math.min(low, speed);
      past.push({ at, speed });
      while (past.length > 1 && past[1].at <= at - LOOK_BACK) past.shift();
      if (used) {
        // Leftover movement never speeds up, so this is another flick. One event can be off, but not two in a row.
        rising = often > 2 && speed > low * 1.6 + 0.25 ? rising + 1 : 0;
        const again = rising > 1;
        const held = at - past[0].at >= LOOK_BACK && speed > SLOWEST && speed > past[0].speed * KEEPS;
        if (again || (held && at > busy)) {
          used = false;
          moved = MEANT;
          id++;
        }
      }
      return { id, way, used, meant: moved >= MEANT, trackpad, speed };
    },
    /** The push that's going on has done something, which takes `lasts`. Speeding up from here on is still the same one. */
    use(at: number, lasts: number) {
      used = true;
      busy = at + lasts;
      rising = 0;
      peak = low = speed;
      Object.assign(before, { peak: before.speed, low: before.speed, rising: 0 });
    },
    /** Nothing came for that long, and the page wasn't frozen. Even one click of a mouse wheel is a new push after this. */
    rest() {
      trackpad = false;
    },
    /** Something else has taken over, so whatever comes next is a new push. */
    forget() {
      last = -Infinity;
    },
  };
}
