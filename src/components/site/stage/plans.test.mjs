import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { extname } from "node:path";
import { test } from "node:test";

registerHooks({ resolve: (name, from, next) => next(name[0] === "." && !extname(name) ? `${name}.ts` : name, from) });
const { flights, sites, times, zulu } = await import("./mission.ts");
const { arrives, asked, costs, handoffs, holder, lengthOf, planIds, plans, say, track, write } = await import("./plans.ts");
const { limits } = await import("./days.ts");
const { decision: words } = await import("../../../content/medevac.ts");

const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9;
const legsOf = (id) => Object.entries(plans[id].flights).flatMap(([who, legs]) => legs.map((leg) => ({ who, ...leg })));

test("every flight takes as long as it did in the mission", () => {
  // A Black Hawk flies back from the pickup, and the plane flies between Bagram and Maymana.
  const speed = lengthOf([sites.pickup.at, sites.maymana.at]) / (times.airfield - times.departScene);
  const hop = flights[1].arrive - flights[1].depart;
  for (const { who, way, leaves, lands } of planIds.flatMap(legsOf)) {
    const takes = who === "plane" ? hop : lengthOf(way) / speed;
    assert.ok(Math.abs(lands - leaves - takes) < 1, `${who} at ${zulu(leaves)}: ${lands - leaves} min should be ${takes}`);
  }
});

test("nobody leaves before they're there, loaded and refueled", () => {
  const [load, fuel, surgery] = [10, 20, 1125];
  for (const id of planIds) {
    for (const [who, legs] of Object.entries(plans[id].flights)) {
      legs.slice(1).forEach((leg, i) => {
        assert.ok(same(leg.way[0], legs[i].way.at(-1)), `${id}: ${who} leaves from where it landed`);
        assert.ok(leg.leaves - legs[i].lands >= fuel, `${id}: ${who} has time on the ground before ${zulu(leg.leaves)}`);
      });
    }
    const [, first] = plans[id].custody;
    assert.ok(Number(zulu(first.from - load).slice(0, 4)) >= surgery, `${id}: the patient is out of surgery`);
    if (plans[id].ready) assert.equal(plans[id].ready - plans[id].flights.pair.at(-1).lands, fuel, `${id}: ready again`);
  }
  // The patient changes aircraft once both pairs are there.
  const { pair, second } = plans.halfway.flights;
  assert.ok(same(pair[0].way.at(-1), second[0].way.at(-1)));
  assert.equal(second[1].leaves - Math.max(pair[0].lands, second[0].lands), load);
});

test("the numbers come from the times", () => {
  const all = planIds.map((id) => [write(costs(id).hospital), write(costs(id).busy), handoffs(id)]);
  assert.deepEqual(all, [
    ["4 h 00 min", "0 min", 2],
    ["3 h 37 min", "6 h 04 min", 2],
    ["3 h 27 min", "2 h 50 min", 3],
  ]);
  assert.deepEqual([say(240), say(217), say(61), say(0)], ["4 hours", "3 hours 37 minutes", "1 hour 1 minute", "0 minutes"]);
  // On the way they only count up.
  assert.deepEqual(costs("there", asked), { hospital: 0, busy: 0 });
  assert.deepEqual(costs("there", asked + 60), { hospital: 60, busy: 5 });
});

test("what the first two stops say is still true if the times change", () => {
  assert.ok(words.ask.includes("two-hour repair") && plans.wait.flights.plane[0].leaves - asked === 120);
  assert.ok(words.situation.includes("can leave Maymana at 1125Z"));
  assert.ok(words.situation.includes(`by ${zulu(asked + limits.patient)}, five hours from now`) && limits.patient === 300);
  const [waits, ...others] = planIds.map((id) => costs(id));
  assert.ok(words.answer.startsWith("All three get the patient there in time."));
  assert.ok([waits, ...others].every(({ hospital }) => hospital <= limits.patient));
  assert.ok(words.answer.includes("Waiting looks best, because Maymana keeps its helicopters."));
  assert.ok(waits.busy === 0 && others.every(({ busy }) => busy > 0));
});

test("the patient is with whoever is flying them, and ends up at Bagram", () => {
  for (const id of planIds) {
    const { custody, flights } = plans[id];
    custody.slice(1, -1).forEach(({ on, from }) => {
      assert.ok(flights[on].some(({ leaves }) => leaves === from), `${id}: they take over when they leave, at ${zulu(from)}`);
    });
    const { on } = custody.at(-2);
    assert.ok(same(track(flights[on], arrives(id)).at, sites.bagram.at), `${id}: at Bagram`);
    assert.equal(holder(id, arrives(id) - 1), custody.at(-2).with);
    assert.equal(holder(id, arrives(id)), "the hospital at Bagram");
  }
  assert.equal(holder(null, asked), "the surgical team");
});
