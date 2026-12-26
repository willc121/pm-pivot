import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { extname } from "node:path";
import { mock, test } from "node:test";

// These files import each other without ".ts", which Node can't do by itself.
registerHooks({ resolve: (name, from, next) => next(name[0] === "." && !extname(name) ? `${name}.ts` : name, from) });
globalThis.window = globalThis;
const { list, listLength, showing } = await import("../stage/journey.ts");
const { createStops } = await import("./stops.ts");

const tall = 900;
let now = 0;
mock.method(performance, "now", () => now);

/** A trackpad flick: it speeds up for 80 ms, and what's left of it slows down for a second or two. [time, distance] */
function flick(total) {
  const up = Array.from({ length: 10 }, (_, i) => (i + 1) / 10);
  for (let v = 1; v > 0.012; ) up.push((v *= 0.983));
  const sum = up.reduce((a, b) => a + b, 0);
  return up.map((v, i) => [i * 8, (v * total) / sum]);
}

/** A page with this many projects and two more parts after them, About and the end. */
function open(count) {
  const out = list.pin + listLength(count);
  const [about, end] = [out + 1, out + 1.5];
  let shown = count - 1;
  let glide = null;
  const page = {
    scroll: 0,
    get targetScroll() {
      return page.scroll;
    },
    get isScrolling() {
      return glide ? "smooth" : false;
    },
    scrollTo(to, how) {
      glide = how.immediate ? null : { to, how, from: page.scroll, began: now };
      if (how.immediate) page.scroll = to;
    },
  };
  const stops = createStops({
    count,
    height: () => tall,
    shown: () => shown,
    pick: (index) => (shown = index),
    after: () => [about, end],
  });
  const until = (time) => {
    now = time;
    if (!glide) return;
    const t = Math.min(1, (now - glide.began) / glide.how.duration / 1000);
    page.scroll = glide.from + (glide.to - glide.from) * glide.how.easing(t);
    if (t === 1) glide = null;
  };
  const rest = () => {
    until(now + 2000);
    return +(page.scroll / tall).toFixed(3);
  };
  return {
    places: { before: showing(count - 2), last: showing(count - 1), out, about, end },
    from: (place) => (page.scroll = place * tall),
    push(way, events) {
      const start = now;
      for (const [at, distance] of events) {
        until(start + at);
        if (!stops.take(way * distance, now, page)) page.scroll = Math.min(end * tall, page.scroll + way * distance);
      }
      return rest();
    },
    press(way) {
      stops.step(way, page, false);
      return rest();
    },
  };
}
const close = (found, wanted, why) =>
  found.forEach((at, i) => assert.ok(Math.abs(at - wanted[i]) < 0.002, `${why}: ${found} should be ${wanted}`));

for (const count of [4, 5]) {
  test(`with ${count} projects, one flick goes from the last one to About, and one more to the end, and back`, () => {
    for (const total of [900, 1500, 4200, 12000]) {
      const { places, from, push } = open(count);
      const { before, last, out, about, end } = places;
      from(last);
      close([1, 1, 1].map((way) => push(way, flick(total))), [about, end, end], `${total} pixels down`);
      close([-1, -1, -1].map((way) => push(way, flick(total))), [about, out, before], `${total} pixels up`);
    }
  });
}

test("another flick on the way to About goes on from there, and doesn't start over", () => {
  const two = [...flick(4200).filter(([at]) => at < 400), ...flick(1500).map(([at, distance]) => [at + 450, distance])];
  const { places, from, push } = open(4);
  from(places.last);
  close([push(1, two), push(-1, two)], [places.end, places.out], "two flicks");
});

test("Page Down and Page Up stop at About too", () => {
  const { places, from, press } = open(4);
  from(places.last);
  close([1, 1, -1, -1, -1].map(press), [places.about, places.end, places.about, places.out, places.before], "five presses");
});
