import assert from "node:assert/strict";
import { test } from "node:test";
import { createPushes } from "./pushes.ts";

/** A trackpad flick: it speeds up for `rise` ms, and what's left of it slows down for a second or two. [time, distance] */
function flick(total, rise = 80, keeps = 0.965) {
  const up = Array.from({ length: rise / 8 }, (_, i) => (i + 1) / (rise / 8));
  for (let v = 1; v > 0.012; ) up.push((v *= keeps ** (8 / 16.7)));
  const sum = up.reduce((a, b) => a + b, 0);
  return up.map((v, i) => [i * 8, (v * total) / sum]);
}
/** The page was busy from `start` to `end`, so everything in between arrives at the end, one right after another. */
const busy = (events, start, end) => events.map(([at, distance]) => [at >= start && at < end ? end : at, distance]);
/** How many times something would move, if every move takes `lasts` ms. */
function moves(events, lasts = 500) {
  const pushes = createPushes();
  let count = 0;
  for (const [at, distance] of events) {
    const { used, meant } = pushes.read(distance, at);
    if (used || !meant) continue;
    pushes.use(at, lasts);
    count++;
  }
  return count;
}

test("one flick moves once, however hard it is", () => {
  for (const total of [420, 1500, 4200, 12000]) assert.equal(moves(flick(total)), 1, `${total} pixels`);
});

test("one flick still moves once when a busy page holds some of it up", () => {
  for (const total of [1500, 4200])
    for (let start = 60; start < 1500; start += 45)
      for (const long of [24, 33, 41]) assert.equal(moves(busy(flick(total), start, start + long)), 1, `${long} ms at ${start}`);
});

test("another flick moves again, even while the first one is still slowing down", () => {
  for (const later of [300, 500, 900]) {
    const first = flick(4200).filter(([at]) => at < later - 40);
    assert.equal(moves([...first, ...flick(1500).map(([at, distance]) => [at + later, distance])]), 2, `${later} ms later`);
  }
});

test("after a pause, one click of a mouse wheel is a new push, whenever Tab ended the one before it", () => {
  // Slow fingers move for a second. Tab comes while they do, as they stop, or once they're long gone.
  for (const tab of [500, 970, 2000]) {
    const pushes = createPushes();
    for (let at = 0; at < 1000; at += 16) {
      if (at > tab && at - 16 <= tab) pushes.use(tab, 500);
      pushes.read(2.4, at);
    }
    pushes.rest();
    if (tab > 1000) pushes.use(tab, 500);
    assert.equal(pushes.read(120, 3000).used, false, `${tab} ms`);
  }
});
