import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { extname } from "node:path";
import { test } from "node:test";

const src = new URL("../../../", import.meta.url);
registerHooks({
  resolve: (name, from, next) => {
    const path = name.startsWith("@/") ? new URL(name.slice(2), src).href : name;
    return next(/^(\.|file:)/.test(path) && !extname(path) ? `${path}.ts` : path, from);
  },
});
const { bestOf, delayIds, flyAll, helped, isLate, legsOf, limits, none, odds, pickup, sliders, spare, start, sums, sumsOf } = await import("./days.ts");
const { answerTo, longestAnswer, percent, saysFor, turnsAt } = await import("./dayWords.ts");
const { asked, lengthOf, planIds, straight, write } = await import("./plans.ts");
const { firstOut, landings, limitAt } = await import("./crowd.ts");
const { z } = await import("./mission.ts");
const { across, leastHigh, pitchOf, rowsOf, SCALE, SPARE, stack, tailOf } = await import("./piles.ts");
const { from, to, weather } = await import("../../../content/days.ts");
const { decision } = await import("../../../content/medevac.ts");
const words = decision.days;

const set = (repair, weather, detour) => ({ repair, weather, detour });
const steps = ({ most, step }) => Array.from({ length: most / step + 1 }, (_, i) => i * step);
/** Every place all three sliders can be at. */
const everywhere = steps(sliders.repair).flatMap((repair) =>
  steps(sliders.weather).flatMap((weather) => steps(sliders.detour).map((detour) => set(repair, weather, detour))),
);
const some = [none, start, set(60, 0, 0), set(75, 60, 5), set(0, 180, 90), set(240, 0, 0), set(240, 45, 90), set(240, 180, 90)];

test("the days are the ones all three places reported on", () => {
  assert.equal(weather.length, 1057);
  assert.match(weather, /^[0-9a-f]+$/);
  assert.deepEqual([from, to], ["2017-11-23", "2021-06-18"]);
});

test("the days go the way they do in the simulation they come from", () => {
  /**
   * For each plan: on how many days the patient is in time, on how many the next person is, how many minutes all of the days take, and how
   * many of them the plane, the first pair and the second pair fly.
   */
  const expected = {
    "0,0,0": [[1057, 1057, 253680, 1057, 0, 0], [1057, 11, 229369, 0, 1057, 0], [1057, 585, 218799, 0, 0, 1057]],
    "120,120,30": [[529, 1057, 316981.23, 1057, 0, 0], [1005, 78, 256921.065, 212, 845, 0], [1028, 465, 249484.349, 122, 143, 792]],
    "60,0,0": [[1057, 1057, 285330.615, 1057, 0, 0], [1057, 53, 232798.548, 120, 937, 0], [1057, 536, 221438.135, 14, 56, 987]],
    "75,60,30": [[847, 1057, 293243.269, 1057, 0, 0], [1053, 75, 250280.331, 186, 871, 0], [1057, 512, 245282.528, 102, 120, 835]],
    "0,180,90": [[1057, 1057, 253680, 1057, 0, 0], [993, 116, 265441.687, 211, 846, 0], [1018, 534, 255086.462, 374, 461, 222]],
    "240,0,0": [[265, 1057, 380282.461, 1057, 0, 0], [959, 20, 247640.748, 127, 930, 0], [1046, 389, 224181.136, 15, 171, 871]],
    "240,180,90": [[265, 1057, 380282.461, 1057, 0, 0], [775, 46, 298319.145, 191, 866, 0], [806, 327, 292246.083, 118, 506, 433]],
  };
  for (const [key, plans] of Object.entries(expected)) {
    const all = flyAll(set(...key.split(",").map(Number)));
    const got = planIds.map((id) => {
      const { inTime, helped } = sums(all[id]);
      const total = all[id].reduce((sum, { takes }) => sum + takes, 0);
      const flown = ["plane", "pair", "second"].map((craft) => all[id].filter(({ by }) => by === craft).length);
      return [inTime, helped, Number(total.toFixed(3)), ...flown];
    });
    assert.deepEqual(got, plans, key);
  }
});

test("without any delay, every day is like the plans before it", () => {
  const all = flyAll(none);
  for (const id of planIds) assert.equal(new Set(all[id].map(({ takes, busy }) => `${takes} ${busy}`)).size, 1);
  assert.deepEqual(
    planIds.map((id) => [write(all[id][0].takes), write(all[id][0].busy)]),
    [["4 h 00 min", "0 min"], ["3 h 37 min", "6 h 04 min"], ["3 h 27 min", "2 h 50 min"]],
  );
});

test("a patient never leaves before they've landed, and always ends up at Bagram", () => {
  for (const delays of some) {
    for (const id of planIds) {
      flyAll(delays)[id].forEach((trip, day) => {
        const legs = legsOf(trip);
        const at = `${Object.values(delays)} ${id} day ${day}`;
        legs.forEach((leg, i) => {
          assert.ok(leg.lands > leg.leaves, at);
          const before = legs[i - 1];
          if (before) assert.ok(leg.leaves > before.lands && leg.way[0] === before.way.at(-1), at);
        });
        assert.equal(legs.at(-1).way.at(-1), straight.at(-1));
        assert.equal(legs.at(-1).lands, asked + trip.takes);
      });
    }
  }
});

test("the plane is as fast to Mazar-e-Sharif as it is to Maymana", () => {
  const { leaves, lands } = legsOf(flyAll(start).there.find(({ by }) => by === "plane")).at(-1);
  assert.ok(Math.abs((lands - leaves) / lengthOf(pickup) - 50 / lengthOf(straight)) < 0.002);
});

test("waiting is the best plan up to the mark and never after it, wherever the other two are", () => {
  assert.equal(turnsAt, 60);
  assert.equal(spare, 9);
  let longest = 0;
  for (const delays of everywhere) {
    const all = flyAll(delays);
    const counts = sumsOf(all);
    const at = Object.values(delays).join();
    assert.equal(bestOf(counts), delays.repair <= turnsAt ? "wait" : "halfway", at);
    // What the heading says without a number.
    assert.equal(counts.wait.helped, weather.length, `${at}: Maymana keeps its helicopters`);
    if (delays.repair > turnsAt) assert.ok(counts.halfway.inTime > counts.wait.inTime, `${at}: halfway is better for this patient`);
    const { answer, past } = saysFor(delays);
    assert.equal(answer === null, at === "0,0,0");
    assert.equal(past, delays.repair > turnsAt);
    for (const id of planIds) for (const { takes } of all[id]) longest = Math.max(longest, takes);
  }
  assert.ok(longest < SCALE.to, `the longest day takes ${write(longest)}, and that's off the scale`);
});

test("while someone drags, the words are true between the steps, too, and there's room for them", () => {
  const seen = new Set();
  const check = (delays) => {
    const { answer, past } = saysFor(delays);
    const { wait } = sumsOf(flyAll(delays));
    const at = Object.values(delays).join();
    assert.equal(/works every day/.test(answer) || answer === null, wait.inTime === wait.days, `${at}: ${answer}`);
    assert.equal(past, delays.repair > turnsAt, at);
    if (answer) seen.add(answer);
  };
  // Only one of them can be between its steps.
  for (let repair = 0; repair <= 240; repair++) for (const [weather, detour] of [[0, 0], [120, 30], [0, 90], [180, 0], [180, 90]]) check(set(repair, weather, detour));
  for (const repair of [60, 75, 240]) {
    for (let weather = 0; weather <= 180; weather += 4) check(set(repair, weather, 90));
    for (let detour = 0; detour <= 90; detour++) check(set(repair, 180, detour));
  }
  for (const answer of [...seen, ...everywhere.map(answerTo)]) assert.ok(!answer || answer.length <= longestAnswer.length, `there's no room for "${answer}"`);
});

test("it only says every day, 100% or 0% if that's so", () => {
  assert.deepEqual([percent(1057, 1057), percent(1056, 1057), percent(1, 1057), percent(0, 1057)], ["100%", "99%", "1%", "0%"]);
  assert.match(answerTo(set(60, 180, 90)), /every day/);
  assert.match(answerTo(set(75, 0, 0)), /four days in five/);
});

test("the crowd on the map does what the days say", () => {
  for (const delays of some) {
    const all = flyAll(delays);
    for (const id of planIds) {
      const at = `${Object.values(delays)} ${id}`;
      assert.ok(firstOut(all[id]) >= z("1125"), `${at}: nobody leaves before the patient can`);
      landings(all[id]).forEach((lands, day) => {
        const early = asked + all[id][day].takes - lands;
        assert.ok(early >= -1 && early <= 17, `${at} day ${day}: it's ${early} min early`);
        assert.equal(lands > limitAt, isLate(all[id][day]), `${at} day ${day}: it's orange if it's late`);
      });
    }
  }
});

test("every day fits in its pile, however small that is", () => {
  for (const density of [1, 1.25, 1.5, 2, 3]) {
    for (let width = 110; width < 720; width += 61) {
      for (const height of [18, 24, 48, 110].map((high) => Math.max(high, leastHigh(weather.length, width, density)))) {
        const pitch = pitchOf(weather.length, { width, height }, density);
        const rows = rowsOf(height, pitch);
        const limit = across(limits.patient) * width;
        const at = `${width}x${height} at ${density}x`;
        for (const delays of some) {
          for (const trips of Object.values(flyAll(delays))) {
            const takes = trips.map((trip) => trip.takes);
            const { column, row } = stack(takes, ((SCALE.to - SCALE.from) / width) * pitch, rows);
            assert.ok(limit + Math.min(...column) * pitch >= -SPARE - 1, `${at}: it runs off the left edge`);
            assert.ok(limit + (Math.max(...column) + 1) * pitch <= width + SPARE + 1, `${at}: it runs off the right edge`);
            assert.ok(Math.max(...row) < rows, `${at}: it's too high`);
            assert.equal(new Set(Array.from(column, (c, day) => `${c} ${row[day]}`)).size, takes.length, `${at}: two of them share a place`);
            trips.forEach((trip, day) => assert.equal(column[day] >= 0, isLate(trip), `${at}: day ${day} is on the wrong side of the limit`));
          }
        }
      }
    }
  }
});

test("a stack has its middle at its time", () => {
  for (const id of planIds) {
    const { takes } = flyAll(none)[id][0];
    const { column } = stack(new Array(1057).fill(takes), 2, 100);
    const middle = limits.patient + ((Math.min(...column) + Math.max(...column) + 1) / 2) * 2;
    assert.ok(Math.abs(middle - takes) <= 2, `${id}: the middle is at ${middle}`);
  }
});

test("the dots of a longer day stay under what's over them on a phone", () => {
  for (const minutes of [60, 75, 90, 240]) {
    const [width, pitch, rows] = [340, 2, 60];
    const takes = flyAll(set(minutes, 0, 0)).wait.map((trip) => trip.takes);
    const { row } = stack(takes, ((SCALE.to - SCALE.from) / width) * pitch, rows);
    assert.ok((Math.max(...row) + 1) * pitch <= tailOf(weather.length, minutes, width, pitch), `${minutes} min`);
  }
});

test("the small print and the credit match the numbers", () => {
  const all = flyAll(set(0, 60, 0));
  const plain = flyAll(none);
  const held = all.there.filter(({ takes }, day) => takes !== plain.there[day].takes).length / weather.length;
  assert.ok(held > 0.18 && held < 0.22, `the weather holds them up on ${held} of the days`);
  assert.ok(words.print("", "").includes("On one in five, the weather holds the Black Hawks up"));
  const count = ["no", "one", "two", "three", "four", "five", "six"];
  assert.ok(words.print("", "").includes(`in the ${count[odds.call / 60]} hours after the Black Hawks are due to leave`));
  const credit = words.credit.map((part) => part.name ?? part).join("");
  assert.ok(credit.includes(`The next person has ${count[limits.next / 60]} hour to reach surgery: Army ATP 4-02.2.`));
  assert.ok(credit.includes(`1 in ${1 / odds.broken} Black Hawks lands needing a repair`));
  assert.ok(delayIds.every((id) => start[id] % sliders[id].step === 0 && sliders[id].most % sliders[id].step === 0));
  assert.ok(flyAll(start).wait.every((trip, day) => helped(day, trip)));
});
