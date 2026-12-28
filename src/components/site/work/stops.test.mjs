import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { extname } from "node:path";
import { mock, test } from "node:test";

// These files import each other without ".ts", which Node can't do by itself.
registerHooks({ resolve: (name, from, next) => next(name[0] === "." && !extname(name) ? `${name}.ts` : name, from) });
globalThis.window = globalThis;
const { list, listLength, projectAt, showing } = await import("../stage/journey.ts");
const { createResting } = await import("./resting.ts");
const { createStops } = await import("./stops.ts");

let now = 0;
mock.method(performance, "now", () => now);

/** Browsers round every position: to a whole pixel, to half of one on a sharp screen, or always down in Safari. */
const rounds = { whole: Math.round, half: (at) => Math.round(at * 2) / 2, down: Math.floor };
/** The places to stop come out whole at 900. At the others they don't. */
const screens = [900, 450, 823, 877, 901].flatMap((tall) =>
  Object.entries(rounds).map(([how, round]) => ({ tall, round, name: `${tall} tall, rounded ${how}` })),
);

/** A trackpad flick: it speeds up for 80 ms, and what's left of it slows down for a second or two. [time, distance] */
function flick(total) {
  const up = Array.from({ length: 10 }, (_, i) => (i + 1) / 10);
  for (let v = 1; v > 0.012; ) up.push((v *= 0.983));
  const sum = up.reduce((a, b) => a + b, 0);
  return up.map((v, i) => [i * 8, (v * total) / sum]);
}
/** Slow fingers, in pixels and pixels per second. */
const drag = (total, speed) => Array.from({ length: total / (speed * 0.008) }, (_, i) => [i * 8, speed * 0.008]);
const click = [[0, 100]];

/** What Lenis does, on a page that rounds. It moves every 16 ms, and slow scrolling gets a tenth closer each time. */
function createPage(longest, round) {
  let move = null;
  const start = (next) => {
    move = next;
    page.isScrolling = "smooth";
  };
  const stop = (at) => {
    move = null;
    page.isScrolling = false;
    page.scroll = page.targetScroll = round(at);
  };
  const page = {
    scroll: 0,
    targetScroll: 0,
    isScrolling: false,
    scrollTo(to, { immediate, duration, easing }) {
      if (immediate) return stop(to);
      const [from, began] = [page.scroll, now];
      start(() => {
        const t = Math.min(1, (now - began) / duration / 1000);
        page.scroll = page.targetScroll = from + (to - from) * easing(t);
        if (t === 1) stop(to);
      });
    },
    scrollBy(distance) {
      const to = (page.targetScroll = Math.max(0, Math.min(longest, page.targetScroll + distance)));
      start(() => {
        page.scroll += (to - page.scroll) / 10;
        if (Math.abs(to - page.scroll) < 0.01) stop(to);
      });
    },
    wait(time) {
      for (const end = now + time; now < end; now += 8) if (now % 16 === 0) move?.();
    },
  };
  return page;
}

/** The homepage with this many projects, and three more parts after them: About, the distance and the end. */
function open(count, { tall, round } = { tall: 900, round: Math.round }) {
  const shows = Array.from({ length: count }, (_, i) => showing(i));
  const out = list.pin + listLength(count);
  const [about, distance, end] = [out + 1, out + 2, out + 3];
  const page = createPage(end * tall, round);
  let shown = 0;
  const stops = createStops({
    count,
    height: () => tall,
    shown: () => shown,
    pick: (index) => (shown = index),
    after: () => [about, distance, end],
  });
  const rest = () => {
    page.wait(2000);
    return page.scroll / tall;
  };
  return {
    /** Every stop on the way down, and on the way back up. */
    down: [...shows, about, distance, end],
    up: [distance, about, out, ...shows.slice(0, -1).reverse(), 0],
    places: { last: shows.at(-1), out, about, distance, end },
    from(place) {
      page.scrollTo(place * tall, { immediate: true });
      shown = projectAt(place, count);
    },
    push(way, events) {
      let at = 0;
      for (const [time, distance] of events) {
        page.wait(time - at);
        at = time;
        if (!stops.take(way * distance, now, page)) page.scrollBy(way * distance);
      }
      return rest();
    },
    press(way) {
      stops.step(way, page, false);
      return rest();
    },
    /** Lands on a project, right where the page was going to be. */
    tab(index) {
      page.scrollTo(showing(index) * tall, { immediate: true });
      shown = index;
      stops.forget();
    },
  };
}
const show = (places) => places.map((at) => at.toFixed(3)).join(" ");
const close = (found, wanted, by, why) =>
  assert.ok(
    found.every((at, i) => Math.abs(at - wanted[i]) <= by),
    `${why}: ${show(found)} should be ${show(wanted)}`,
  );

for (const count of [4, 5]) {
  test(`with ${count} projects, a flick, a click or a key moves one step, down to the end and back up to the top`, () => {
    for (const screen of screens) {
      const { down, up, push, press } = open(count, screen);
      const moves = { "a click": (way) => push(way, click), "a key": press };
      for (const total of [900, 1500, 4200, 12000]) moves[`a flick of ${total}`] = (way) => push(way, flick(total));
      for (const [what, move] of Object.entries(moves)) {
        close(down.map(() => move(1)), down, 1.01 / screen.tall, `${screen.name}, ${what} down`);
        close(up.map(() => move(-1)), up, 1.01 / screen.tall, `${screen.name}, ${what} up`);
      }
    }
  });
}

test("slow fingers move the page by hand, down through About and the distance and back up to the last project", () => {
  for (const screen of screens)
    for (const speed of [60, 300]) {
      const { places, from, push } = open(4, screen);
      const { last, out, about, distance, end } = places;
      from(last);
      const found = [0.5, 0.5, 1, 1.1, -1, -0.4, -0.6, -0.5, -0.6].map((far) =>
        push(Math.sign(far), drag(Math.abs(far) * screen.tall, speed)),
      );
      // The first 30 pixels can be fingers coming to rest, so they don't move the list.
      const rest = 30 / screen.tall;
      const wanted = [out + 0.5 - rest, about - rest, distance - rest, end, distance, about + 0.6, about, out + 0.5, out];
      close(found, wanted, 6 / screen.tall, `${screen.name}, ${speed} pixels a second`);
    }
});

test("another flick on the way to About goes on from there, and doesn't start over", () => {
  const two = [...flick(4200).filter(([at]) => at < 400), ...flick(1500).map(([at, distance]) => [at + 448, distance])];
  const { places, from, push } = open(4);
  from(places.last);
  close([push(1, two), push(-1, two)], [places.distance, places.out], 0.002, "two flicks");
});

test("one click after Tab goes on from where Tab landed, whatever the wheel was doing before", () => {
  // Fingers that stop suddenly leave a push that one click can pass for the rest of.
  const before = { "slow fingers": drag(300, 150), "a flick": flick(4200).filter(([at]) => at < 1900) };
  for (const screen of screens)
    for (const [what, events] of Object.entries(before)) {
      const { down, from, push, tab } = open(4, screen);
      from(0);
      push(1, events);
      tab(1);
      close([push(1, click)], [down[2]], 1.01 / screen.tall, `${screen.name}, after ${what}`);
    }
});

test("when the window changes size, the page stays on the part it was resting on, and only then", () => {
  let [tall, large] = [900, false];
  const places = () => [
    { part: "About", bottom: false, at: 4.35 * tall },
    { part: "the distance", bottom: false, at: 5.35 * tall },
    // With very large text this one is taller than the screen.
    ...(large ? [{ part: "the distance", bottom: true, at: 5.75 * tall }] : []),
    { part: "the end", bottom: false, at: 6.35 * tall },
  ];
  const resting = createResting(places);
  const rest = (at) => [0, 1, 2].forEach(() => resting.follow(at));

  for (const { round, name } of screens)
    for (const at of [4.35, 5.35, 6.35]) {
      tall = 900;
      rest(round(at * tall));
      // Someone drags the window's edge, so it changes a little at a time.
      for (tall of [893, 877, 823.5, 640, 901, 1213]) {
        assert.equal(resting.moved(), at * tall, `${name}, resting at ${at}`);
        resting.follow(round(at * tall));
      }
    }

  tall = 900;
  rest(4.8 * tall);
  tall = 700;
  assert.equal(resting.moved(), undefined, "slow fingers left it halfway");
  [tall, large] = [900, true];
  rest(5.75 * tall);
  [tall, large] = [1400, false];
  assert.equal(resting.moved(), 5.35 * tall, "all of it fits now");
  resting.forget();
  assert.equal(resting.moved(), undefined);
});
