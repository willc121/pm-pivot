// The third stop of the part where the plane breaks down: every plan on every real day. This runs its sliders, its numbers, its dots
// and the crowd on the map.
import { clamp } from "../frame";
import { firstOut, landings, limitAt } from "./crowd";
import { delayIds, flyAll, isLate, none, sliders, start, sumsOf, type DelayId, type Delays, type Trip } from "./days";
import { percent } from "./dayWords";
import { createBlock, createPile } from "./piles";
import { arrives, asked, type PlanId } from "./plans";

/** When each slider moves by itself: how long after the page gets there, and how long it takes. In seconds. */
const TURNS: Record<DelayId, [from: number, takes: number]> = { repair: [0.8, 1.5], weather: [2.4, 1], detour: [3.5, 0.7] };
/** When all of them have. */
const SET = Math.max(...delayIds.map((id) => TURNS[id][0] + TURNS[id][1])) + 0.15;
/** How far behind a finger the dots are, and how fast everything gets to a step. In seconds. */
const CATCH = { finger: 0.03, step: 0.08 };
/** Once a finger has been still for this long, the dots go to the closest step. In seconds. */
const REST = 0.12;
/** How long after the last change it's read out. In seconds. Someone on the keyboard presses more than once. */
const READ = 0.9;
/** How long everyone waits at Maymana before the first one leaves: the first time, and after that. In seconds. */
const WAIT = [SET + 0.4, 0.5];
/** How long it takes to go back to the start. In seconds. */
const BACK = 0.5;
/** Minutes that go by in a second: while they fly together, when only the plane is left, and when everyone waits for the plane. */
const PACE = { flock: 58, plane: 95, wait: 58 };

/** Changes a word in place, if it's a new one. A new piece of text would make the browser check the whole page. */
export function put(item: HTMLElement, text: string) {
  const inside = item.firstChild;
  // A browser that translates the page wraps it in something else.
  if (inside?.nodeType !== Node.TEXT_NODE) item.textContent = text;
  else if ((inside as Text).data !== text) (inside as Text).data = text;
}

const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));
/** The closest place a slider can stop at. */
export const stepOf = (id: DelayId, minutes: number) => clamp(Math.round(minutes / sliders[id].step) * sliders[id].step, 0, sliders[id].most);

type Crowd = { trips: Trip[]; now: number };

export function createDays(
  plans: { id: PlanId; plan: HTMLElement; canvas: HTMLCanvasElement; block: HTMLCanvasElement; numbers: HTMLElement[] }[],
  box: HTMLElement,
  tell: {
    /** A slider got to another step. */
    changed: (now: Delays) => void;
    /** From here on the heading answers. */
    settled: () => void;
    /** Everything has been the same for a moment. */
    read: () => void;
  },
) {
  const handles = new Map(delayIds.map((id) => [id, box.querySelector<HTMLElement>(`[data-delay=${id}]`)!]));
  const piles = plans.map(({ canvas }) => createPile(canvas));
  const blocks = plans.map(({ block }) => createBlock(block));
  /** What the sliders say, in their own steps. */
  let set = none;
  /** Where the handles are, and what the dots and the numbers show. Both of them end up at what's set. */
  const at = { ...none };
  const shown = { ...none };
  let sums = sumsOf(flyAll(set));
  /** The slider someone has hold of, how far along they are, and how long they have been still. */
  let held: { id: DelayId; at: number; still: number } | null = null;
  /** How long ago the last change was, until it has been read out. */
  let unread = Infinity;
  /** How long the sliders have been moving by themselves. It's null before that and after. */
  let turning: number | null = null;
  let turned = false;
  let plan: PlanId = "halfway";
  let crowd: Crowd | null = null;
  let pace = 0;
  /** It goes back to the start before it flies again. */
  let back: { from: number; time: number } | null = null;
  let landed: number[] = [];
  let inTime = 0;
  let [first, last] = [0, 0];

  const send = (now = asked) => {
    crowd = { trips: flyAll(set)[plan], now };
    landed = landings(crowd.trips);
    inTime = crowd.trips.filter((trip) => !isLate(trip)).length;
    [first, last] = [firstOut(crowd.trips), Math.max(...landed)];
    [back, pace] = [null, 0];
  };
  const again = () => {
    if (!crowd) return;
    // Nobody has left yet, so nothing has to go back.
    if (!back && crowd.now <= first) return send(crowd.now);
    back ??= { from: crowd.now, time: 0 };
  };
  /** Draws the days with what's shown. */
  const show = () => {
    const all = flyAll(shown);
    sums = sumsOf(all);
    plans.forEach(({ id, plan, numbers }, i) => {
      piles[i].show(all[id].map(({ takes }) => takes));
      plan.style.setProperty("--start", `${piles[i].start().toFixed(1)}px`);
      const { days, inTime, helped } = sums[id];
      [inTime, helped].forEach((part, k) => put(numbers[k], percent(part, days)));
    });
  };
  const turn = (id: DelayId) => handles.get(id)!.style.setProperty("--at", (at[id] / sliders[id].most).toFixed(4));
  /** Moves one of them toward its goal. Returns whether it wasn't there yet. */
  const follow = (what: Delays, id: DelayId, goal: number, behind: number) => {
    const far = goal - what[id];
    if (!far) return false;
    what[id] = Math.abs(far) < 0.1 ? goal : what[id] + far * behind;
    return true;
  };
  const change = (next: Delays) => {
    if (delayIds.every((id) => next[id] === set[id])) return;
    set = next;
    tell.changed(set);
  };
  const settle = () => {
    [turning, turned, unread] = [null, true, 0];
    tell.settled();
  };
  /** Moves whatever hasn't moved by itself yet. */
  const skip = () => {
    if (turned && turning === null) return;
    change(start);
    settle();
    again();
  };

  return {
    piles,
    blocks,
    /** The page is at this stop now, with this plan on the map. The first time, the sliders move by themselves. */
    arrive(id: PlanId) {
      plan = id;
      Object.assign(at, set);
      Object.assign(shown, set);
      show();
      delayIds.forEach(turn);
      send();
      if (!turned) [turning, turned] = [0, true];
      tell.changed(set);
    },
    /** The page is somewhere else now. Returns what the sliders say. */
    leave() {
      if (turning !== null) skip();
      [crowd, held, unread] = [null, null, Infinity];
      return set;
    },
    skip,
    /** Someone moves a slider this far, in minutes. */
    slide(id: DelayId, minutes: number) {
      // The ones that haven't moved by themselves yet stay where they are.
      if (turning !== null) settle();
      // A screen reader can move one from the stops before this one.
      else if (!turned) skip();
      held = { id, at: minutes, still: 0 };
      unread = Infinity;
      change({ ...set, [id]: stepOf(id, minutes) });
      if (crowd) back ??= { from: crowd.now, time: 0 };
    },
    /** They let go of it. */
    drop() {
      if (!held) return;
      [held, unread] = [null, 0];
      again();
    },
    /** Returns what the sliders say. */
    pick(id: PlanId) {
      plan = id;
      // They don't want to wait for the rest of the start.
      if (turning === null) again();
      else skip();
      return set;
    },
    /** Draws a frame. Returns the crowd, how many of its days have made it so far and how many are too late, and how much of its time is over. */
    draw(dt: number) {
      if (turning !== null) {
        turning += dt;
        for (const id of delayIds) {
          const [from, takes] = TURNS[id];
          const now = start[id] * smooth((turning - from) / takes);
          if (now === at[id]) continue;
          at[id] = shown[id] = now;
          turn(id);
          change({ ...set, [id]: stepOf(id, now) });
          show();
        }
        if (turning >= SET) {
          settle();
          again();
        }
      } else if (crowd) {
        if (held) held.still += dt;
        const [finger, step] = [CATCH.finger, CATCH.step].map((time) => 1 - Math.exp(-dt / time));
        let moved = false;
        for (const id of delayIds) {
          const theirs = held?.id === id ? held : null;
          if (follow(at, id, theirs?.at ?? set[id], theirs ? 1 : step)) turn(id);
          const moving = theirs && theirs.still < REST;
          moved = follow(shown, id, moving ? theirs.at : set[id], moving ? finger : step) || moved;
        }
        if (moved) show();
        const before = unread;
        unread += dt;
        if (before < READ && unread >= READ) tell.read();
      }
      // They only draw something if it's new, or if they have a new size.
      plans.forEach(({ id }, i) => blocks[i].draw(sums[id].helped));
      if (!crowd) return { crowd, inTime: 0, late: 0, part: 0 };
      if (back) {
        back.time += dt;
        crowd.now = back.from + (asked - back.from) * smooth(back.time / BACK);
        // Nobody leaves while someone has hold of a slider.
        if (back.time >= BACK && !held) send();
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
      plans.forEach(({ id }, i) => piles[i].draw(id === plan && dark > 0 && now < last ? (day) => (landed[day] <= now ? 1 : 1 - 0.5 * dark) : null));
      return {
        crowd,
        inTime: Math.min(inTime, landed.filter((at) => at <= now).length),
        late: now < limitAt ? 0 : landed.length - inTime,
        part: clamp((now - asked) / (last - asked)),
      };
    },
  };
}
