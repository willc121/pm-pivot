// The third stop of the part where the plane breaks down: every plan on every real day. This runs its switches, its numbers, its dots
// and the crowd on the map.
import { clamp } from "../frame";
import { firstOut, landings, limitAt } from "./crowd";
import { flyAll, isLate, sums, wrongIds, type Trip, type Wrong } from "./days";
import { createBlock, createPile } from "./piles";
import { arrives, asked, costs, write, type PlanId } from "./plans";

const none: Wrong = { breaks: false, weather: false, call: false };
export const every: Wrong = { breaks: true, weather: true, call: true };
export const percent = (part: number, whole: number) => (100 * part) / whole;

/** When each switch turns on by itself, in seconds after the page gets there. There's time to see what each one does. */
const TURNS = [0.9, 1.9, 2.9];
/** Someone who presses one right when it turns on by itself wants it on. In seconds. */
const TOO = 0.4;
/** How long the numbers take to get to new ones. In seconds. */
const COUNT = 0.55;
/** How long everyone waits at Maymana before the first one leaves: the first time, and after that. In seconds. */
const WAIT = [3.5, 0.5];
/** How long it takes to go back to the start. In seconds. */
const BACK = 0.5;
/** Minutes that go by in a second: while they fly together, when only the plane is left, and when everyone waits for the plane. */
const PACE = { flock: 58, plane: 95, wait: 58 };

/** Changes a word in place, if it's a new one. A new piece of text would make the browser check the whole page. */
export function put(item: HTMLElement, text: string) {
  const inside = item.firstChild as Text | null;
  if (!inside) item.textContent = text;
  else if (inside.data !== text) inside.data = text;
}

const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));

export type Crowd = { trips: Trip[]; now: number };

export function createDays(
  plans: { id: PlanId; plan: HTMLElement; canvas: HTMLCanvasElement; block: HTMLCanvasElement; numbers: HTMLElement[] }[],
  tell: {
    /** The switches changed. */
    changed: (now: Wrong) => void;
    /** Everything that turns on by itself has, or they changed something. It's called every time they do. */
    settled: (now: Wrong) => void;
  },
) {
  const piles = plans.map(({ canvas }) => createPile(canvas));
  const blocks = plans.map(({ block }) => createBlock(block));
  let wrong = none;
  let trips = flyAll(wrong);
  /** How long the switches have been turning on by themselves. It's null before that and after. */
  let turning: number | null = null;
  let turned = false;
  let numbers = plans.map(() => ({ from: [0, 0], to: [0, 0] }));
  let counting = COUNT;
  let plan: PlanId = "halfway";
  let crowd: Crowd | null = null;
  let pace = 0;
  /** It goes back to the start before it flies again. */
  let back: { from: number; time: number } | null = null;
  let landed: number[] = [];
  let inTime = 0;
  let [first, last] = [0, 0];

  const send = (now = asked) => {
    crowd = { trips: trips[plan], now };
    landed = landings(crowd.trips);
    inTime = crowd.trips.filter((trip) => !isLate(trip)).length;
    [first, last] = [firstOut(crowd.trips), Math.max(...landed)];
    [back, pace] = [null, 0];
  };
  const again = () => {
    if (!crowd) return;
    // Nobody has left yet, so nothing has to go back.
    if (!back && crowd.now <= first && crowd.now <= firstOut(trips[plan])) return send(crowd.now);
    back ??= { from: crowd.now, time: 0 };
  };
  const shown = () => numbers.map(({ from, to }) => to.map((_, k) => from[k] + (to[k] - from[k]) * smooth(counting / COUNT)));
  const aim = (from: number[][]) => {
    numbers = plans.map(({ id }, i) => {
      const { days, inTime, helped } = sums(trips[id]);
      return { from: from[i], to: [percent(inTime, days), wrong.call ? percent(helped, days) : costs(id).busy] };
    });
  };
  const stack = (slide = true) =>
    plans.forEach(({ id, plan }, i) => {
      piles[i].show(
        trips[id].map(({ takes }) => takes),
        slide,
      );
      plan.style.setProperty("--start", `${piles[i].start().toFixed(1)}px`);
    });
  const change = (next: Wrong) => {
    // The second number counts something else now, so it starts over.
    const from = shown().map(([first, second]) => [first, next.call === wrong.call ? second : 0]);
    const before = trips;
    [wrong, trips] = [next, flyAll(next)];
    aim(from);
    counting = 0;
    // Someone else getting hurt doesn't change how long this patient takes.
    if (trips !== before) stack();
    tell.changed(next);
    again();
  };
  const settle = () => {
    turning = null;
    tell.settled(wrong);
  };
  /** Turns on whatever hasn't turned on by itself yet. */
  const skip = () => {
    if (turned && turning === null) return;
    turned = true;
    if (crowd) change(every);
    else wrong = every;
    settle();
  };

  return {
    piles,
    blocks,
    /** The page is at this stop now, with this plan on the map. The first time, the switches turn on by themselves. */
    arrive(id: PlanId) {
      plan = id;
      trips = flyAll(wrong);
      aim(shown());
      numbers.forEach((number) => (number.from = number.to));
      counting = 0;
      // The page is still gliding, and the piles are only just fading in.
      stack(false);
      send();
      if (!turned) [turning, turned] = [0, true];
      tell.changed(wrong);
    },
    /** The page is somewhere else now. Returns what's on. */
    leave() {
      if (turning !== null) skip();
      crowd = null;
      return wrong;
    },
    skip,
    turn(id: keyof Wrong) {
      // A screen reader can press one from the stops before this one.
      if (!turned) skip();
      const itself = turning !== null && wrong[id] && turning - TURNS[wrongIds.indexOf(id)] < TOO;
      if (!itself) change({ ...wrong, [id]: !wrong[id] });
      settle();
    },
    /** Returns what's on. */
    pick(id: PlanId) {
      plan = id;
      // They don't want to wait for the rest of the start.
      if (turning === null) again();
      else skip();
      return wrong;
    },
    /** Draws a frame. Returns the crowd, how many of its days have made it so far and how many are too late, and how much of its time is over. */
    draw(dt: number) {
      if (turning !== null) {
        const before = turning;
        turning += dt;
        wrongIds.forEach((id, i) => {
          if (before < TURNS[i] && turning! >= TURNS[i]) change({ ...wrong, [id]: true });
        });
        if (turning >= TURNS.at(-1)! + COUNT) settle();
      }
      if (counting < COUNT) {
        counting += dt;
        shown().forEach(([first, second], i) => {
          const texts = [`${Math.round(first)}%`, wrong.call ? `${Math.round(second)}%` : write(second + 1e-6)];
          plans[i].numbers.forEach((number, k) => put(number, texts[k]));
        });
      }
      // They only draw something if it's new, or if they have a new size.
      if (wrong.call) shown().forEach(([, second], i) => blocks[i].draw(Math.round((second / 100) * trips[plans[i].id].length)));
      if (!crowd) return { crowd, inTime: 0, late: 0, part: 0 };
      if (back) {
        back.time += dt;
        crowd.now = back.from + (asked - back.from) * smooth(back.time / BACK);
        if (back.time >= BACK) send();
      } else if (crowd.now < first) {
        crowd.now = Math.min(first, crowd.now + ((first - asked) / WAIT[turning === null ? 1 : 0]) * dt);
      } else {
        const goal = plan === "wait" ? PACE.wait : crowd.now < arrives(plan) + 20 ? PACE.flock : PACE.plane;
        pace += (goal - pace) * (1 - Math.exp(-dt / 0.2));
        crowd.now = Math.min(last, crowd.now + pace * dt);
      }
      const { now } = crowd;
      // The days of the plan on the map go dark when the first one leaves, and light up when they get there.
      const dark = smooth((now - first + 12) / 24);
      plans.forEach(({ id }, i) => piles[i].draw(dt, id === plan && dark > 0 && now < last ? (day) => (landed[day] <= now ? 1 : 1 - 0.5 * dark) : null));
      return {
        crowd,
        inTime: Math.min(inTime, landed.filter((at) => at <= now).length),
        late: now < limitAt ? 0 : landed.length - inTime,
        part: clamp((now - asked) / (last - asked)),
      };
    },
  };
}
