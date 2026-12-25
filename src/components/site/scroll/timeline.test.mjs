import assert from "node:assert/strict";
import { test } from "node:test";
import { createPlayer, createTimeline } from "./timeline.ts";

const moments = [
  { at: 0, from: 0, to: 0.05, takes: 0 },
  { at: 1, from: 0.9, to: 1.1, takes: 1.6 },
  { at: 3.4, from: 2.9, to: 3.5, takes: 2.4, still: true },
];
const { read, find, where, end } = createTimeline(moments, 5);
const close = (a, b, why) => assert.ok(Math.abs(a - b) < 1e-9, `${why}: ${a} should be ${b}`);

test("on a touch screen every moment is as far from the next, and the story still gets to all of them", () => {
  moments.forEach(({ at }, i) => close(read(where(i, true)), at, `moment ${i}`));
  close(where(2, true) - where(1, true), where(1, true) - where(0, true), "the distance");
  close(read(end.touch), end.wheel, "the end");
});

test("a place in the story and a place on the page lead to each other", () => {
  let last = -1;
  for (let at = 0; at <= 5; at += 0.05) {
    close(read(find(at)), at, "there and back");
    assert.ok(find(at) > last, "it only goes forward");
    last = find(at);
  }
});

test("a swipe plays the story at its own pace, and a second one hurries it", () => {
  /** How many seconds it takes to get to `goal` when the page is already at `scroll`. */
  const plays = (scroll, goal) => {
    const play = createPlayer({ moments, read });
    let now = 0;
    const tick = (scroll) => play({ now: (now += 1000 / 60), dt: 1 / 60, scroll: scroll * 800, height: 800 });
    tick(0);
    for (let at = 0; at < scroll; at += 0.1) tick(at);
    const start = now;
    while (tick(scroll) < goal - 0.02) assert.ok(now < 10000, "it never gets there");
    return (now - start) / 1000;
  };
  const one = plays(where(1, true), 1);
  assert.ok(one > 0.8 && one < 1.8, `${one} s`);
  assert.ok(plays(where(2, true), 1) < one / 2);
});
