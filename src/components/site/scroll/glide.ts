import { clamp } from "../frame";

/** A part of the way, in screens, and how many seconds it takes. */
export type Leg = { far: number; takes: number; still?: boolean };

/** How fast it sets off. It's a little faster than average, so it answers at once and there's still time to follow it. */
const START = 1.4;
/** Leaves at one speed and arrives at another, where 1 is the average. */
const ease = (t: number, leaves: number, arrives: number) =>
  leaves * (t ** 3 - 2 * t ** 2 + t) + 3 * t ** 2 - 2 * t ** 3 + arrives * (t ** 3 - t ** 2);

/** One glide through every part of the way. It starts at once, and slows down before it gets there. */
export function glide(legs: Leg[]) {
  const duration = legs.reduce((sum, { takes }) => sum + takes, 0);
  const whole = legs.reduce((sum, { far }) => sum + far, 0);
  /** How fast it goes from each part into the next. Next to one where nothing moves, nobody sees how fast it is. */
  const joins = legs.map((leg, i) => {
    const next = legs[i + 1];
    return !next || leg.still || next.still ? 0 : (START * next.far) / next.takes;
  });
  const easing = (t: number) => {
    let [i, time, done] = [0, t * duration, 0];
    while (i < legs.length - 1 && time > legs[i].takes) {
      time -= legs[i].takes;
      done += legs[i++].far;
    }
    const { far, takes, still } = legs[i];
    const through = clamp(time / takes);
    if (still) return (done + far * through) / whole;
    const average = far / takes;
    const leaves = i && joins[i - 1] ? Math.min(3, joins[i - 1] / average) : START;
    return (done + far * ease(through, leaves, Math.min(3, joins[i] / average))) / whole;
  };
  return { duration, easing };
}
