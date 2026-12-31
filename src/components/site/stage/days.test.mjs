import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { extname } from "node:path";
import { test } from "node:test";

registerHooks({ resolve: (name, from, next) => next(name[0] === "." && !extname(name) ? `${name}.ts` : name, from) });
const { answerTo, flyAll, helped, isLate, limits, odds, pickup, spare, sums, wrongIds } = await import("./days.ts");
const { asked, lengthOf, planIds, straight, write } = await import("./plans.ts");
const { firstOut, landings, limitAt } = await import("./crowd.ts");
const { z } = await import("./mission.ts");
const { across, leastHigh, pitchOf, rowsOf, SCALE, SPARE, stack } = await import("./piles.ts");
const { from, to, weather } = await import("../../../content/days.ts");
const { decision } = await import("../../../content/medevac.ts");
const words = decision.days;

/** Something breaks, bad weather, someone else gets hurt. */
const turnedOn = (key) => ({ breaks: key[0] === "1", weather: key[1] === "1", call: key[2] === "1" });
const every = ["000", "001", "010", "011", "100", "101", "110", "111"];

test("the days are the ones all three places reported on", () => {
  assert.equal(weather.length, 1057);
  assert.match(weather, /^[0-9a-f]+$/);
  assert.deepEqual([from, to], ["2017-11-23", "2021-06-18"]);
});

test("every combination gives what the simulation it comes from gives", () => {
  /** On how many days the patient gets there in time, on how many the next person can be helped, and how long it takes on average. */
  const expected = {
    "000": [[1057, null, 240], [1057, null, 217], [1057, null, 207]],
    "001": [[1057, 1057, 240], [1057, 16, 217], [1057, 583, 207]],
    "010": [[1057, null, 240], [1057, null, 216.139], [1057, null, 208.164]],
    "011": [[1057, 1057, 240], [1057, 158, 216.139], [1057, 614, 208.164]],
    100: [[267, null, 359.451], [908, null, 242.042], [1027, null, 214.232]],
    101: [[267, 1057, 359.451], [908, 11, 242.042], [1027, 264, 214.232]],
    110: [[267, null, 359.451], [794, null, 261.947], [894, null, 238.636]],
    111: [[267, 1057, 359.451], [794, 121, 261.947], [894, 319, 238.636]],
  };
  for (const key of every) {
    const all = flyAll(turnedOn(key));
    const got = planIds.map((id) => {
      const { inTime, helped } = sums(all[id]);
      const average = all[id].reduce((sum, { takes }) => sum + takes, 0) / weather.length;
      return [inTime, key[2] === "1" ? helped : null, Number(average.toFixed(3))];
    });
    assert.deepEqual(got, expected[key], `with ${wrongIds.filter((id) => turnedOn(key)[id]).join(" and ") || "nothing"} on`);
  }
});

test("with nothing else wrong, every day is like the plans before it", () => {
  const all = flyAll(turnedOn("000"));
  for (const id of planIds) assert.equal(new Set(all[id].map(({ takes, busy }) => `${takes} ${busy}`)).size, 1);
  assert.deepEqual(
    planIds.map((id) => [write(all[id][0].takes), write(all[id][0].busy)]),
    [["4 h 00 min", "0 min"], ["3 h 37 min", "6 h 04 min"], ["3 h 27 min", "2 h 50 min"]],
  );
});

test("a patient never leaves before they've landed, and always ends up at Bagram", () => {
  for (const key of every) {
    for (const id of planIds) {
      flyAll(turnedOn(key))[id].forEach((trip, day) => {
        trip.legs.forEach((leg, i) => {
          const before = trip.legs[i - 1];
          if (before) assert.ok(leg.leaves > before.lands && leg.way[0] === before.way.at(-1), `${key} ${id} day ${day}`);
        });
        assert.equal(trip.legs.at(-1).way.at(-1), straight.at(-1));
        assert.ok(trip.takes >= 180 && trip.takes <= 480, `${key} ${id} day ${day}: ${trip.takes} min is off the scale`);
      });
    }
  }
});

test("the plane is as fast to Mazar-e-Sharif as it is to Maymana", () => {
  const { legs } = flyAll(turnedOn("111")).there.find(({ legs }) => legs[1]?.way === pickup);
  const [, { leaves, lands }] = legs;
  assert.ok(Math.abs((lands - leaves) / lengthOf(pickup) - 50 / lengthOf(straight)) < 0.002);
  assert.ok(leaves >= asked + 120 + 32 + 20 && leaves <= asked + 120 + 32 + 20 + odds.late);
});

test("the next person is always in time while the helicopters are at Maymana", () => {
  assert.equal(spare, 9);
  assert.ok(flyAll(turnedOn("111")).wait.every((trip, day) => helped(day, trip)));
});

test("the crowd on the map does what the days say", () => {
  for (const key of every) {
    const all = flyAll(turnedOn(key));
    for (const id of planIds) {
      assert.ok(firstOut(all[id]) >= z("1125"), `${key} ${id}: nobody leaves before the patient can`);
      landings(all[id]).forEach((lands, day) => {
        const early = asked + all[id][day].takes - lands;
        assert.ok(early >= 0 && early <= 17, `${key} ${id} day ${day}: it's ${early} min early`);
        assert.equal(lands > limitAt, isLate(all[id][day]), `${key} ${id} day ${day}: it's orange if it's late`);
      });
    }
  }
});

test("every day fits in its pile, however small that is", () => {
  const all = every.flatMap((key) => Object.values(flyAll(turnedOn(key)))).map((trips) => trips.map(({ takes }) => takes));
  for (const density of [1, 1.25, 1.5, 2, 3]) {
    for (let width = 110; width < 720; width += 61) {
      for (const height of [18, 24, 48, 110].map((high) => Math.max(high, leastHigh(weather.length, width, density)))) {
        const pitch = pitchOf(weather.length, { width, height }, density);
        const rows = rowsOf(height, pitch);
        const limit = across(limits.patient) * width;
        for (const takes of all) {
          const { column, row } = stack(takes, ((SCALE.to - SCALE.from) / width) * pitch, rows);
          const at = `${width}x${height} at ${density}x`;
          assert.ok(limit + Math.min(...column) * pitch >= -SPARE - 1, `${at}: it runs off the left edge`);
          assert.ok(limit + (Math.max(...column) + 1) * pitch <= width + SPARE + 1, `${at}: it runs off the right edge`);
          assert.ok(Math.max(...row) < rows, `${at}: it's too high`);
          const places = new Set(Array.from(column, (c, day) => `${c} ${row[day]}`));
          assert.equal(places.size, takes.length, `${at}: two of them share a place`);
        }
      }
    }
  }
});

test("what the page says about the days is true", () => {
  /** What a share of the days is in words. */
  const often = (part) => {
    const words = [
      [0.93, 0.995, "almost every day"],
      [0.81, 0.89, "more than four days in five"],
      [0.23, 0.27, "one day in four"],
      [0.18, 0.22, "one day in five"],
    ].find(([least, most]) => part >= least && part < most);
    assert.ok(words, `there are no words here for ${part}`);
    return words[2];
  };
  for (const key of every) {
    const wrong = turnedOn(key);
    const all = flyAll(wrong);
    const says = words.answers[answerTo(wrong)];
    if (key === "000") {
      assert.equal(says, undefined);
      continue;
    }
    const share = (id, what) => sums(all[id])[what] / weather.length;
    const none = 1 - share("halfway", "helped");
    const rest = `${none < 0.6 ? "often" : none < 0.9 ? "usually" : "almost always"} leaves no helicopter ready for the next person.`;
    if (wrong.breaks) {
      const works = `Now waiting works only ${often(share("wait", "inTime"))}. Meeting halfway still works ${often(share("halfway", "inTime"))}`;
      assert.equal(says, `${works}${wrong.call ? `, but ${rest}` : "."}`);
      continue;
    }
    assert.ok(planIds.every((id) => !all[id].some(isLate)));
    // The plane has to come if they can't fly over the pass, or can't even leave.
    const picked = all.halfway.filter(({ legs }) => [pickup, straight].includes(legs.at(-1).way)).length / weather.length;
    const stops = wrong.weather && `Weather stops the Black Hawks ${often(picked)}`;
    assert.equal(
      says,
      !wrong.weather
        ? `All three still get there in time. But meeting halfway ${rest}`
        : wrong.call
          ? `${stops}, and the plane picks the patient up instead. But meeting halfway ${rest}`
          : `${stops}. The plane picks the patient up instead, so all three still get there in time.`,
    );
  }

  const count = ["no", "one", "two", "three", "four", "five", "six"];
  const print = words.print("", "", "");
  assert.ok(print.includes(`up to ${count[odds.late / 60]} hours longer`) && print.includes(`within ${count[odds.call / 60]} hours`));
  const credit = words.credit.map((part) => part.name ?? part).join("");
  assert.ok(credit.includes(`The next person has ${count[limits.next / 60]} hour to reach surgery: Army ATP 4-02.2.`));
  assert.ok(credit.includes(`1 in ${1 / odds.broken} Black Hawks lands needing a repair`));
});
