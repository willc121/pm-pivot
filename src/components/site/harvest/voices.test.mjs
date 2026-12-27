import assert from "node:assert/strict";
import { test } from "node:test";
import { voices } from "../../../content/voices.ts";
import { flight, rests } from "./flight.ts";
import { createMouse } from "./mouse.ts";

test("there are 83 quotes, each its own, each linked to where it came from", () => {
  assert.equal(voices.length, 83);
  assert.equal(new Set(voices.map(({ id }) => id)).size, 83);
  for (const { id, name, where, text, url } of voices) {
    assert.ok(name && where && text, `${id} is missing something`);
    assert.equal(new URL(url).protocol, "https:", `${id} needs an https link`);
  }
});

test("one quote opens the wall, and another one ends it", () => {
  const [leads, finales] = [voices.filter(({ lead }) => lead), voices.filter(({ finale }) => finale)];
  assert.deepEqual([leads.length, finales.length], [1, 1]);
  assert.notEqual(leads[0], finales[0]);
});

test("the story goes in order", () => {
  const { madeUp, real, gone, lead, few, dozens, back, told, finale, end } = flight;
  const steps = {
    "it says what came before was made up, before it says this is real": [madeUp.from, real.from],
    "the first quote lands on a screen the demo has left": [gone.to, lead.to],
    "the first quote is alone for a moment before a few more set off": [lead.to, few.from],
    "a few come before dozens": [few.from, dozens.from],
    "every quote has landed before the whole wall is in view": [dozens.to, back.to],
    "the words under the wall wait until every quote has landed": [dozens.to, told.from],
    "the whole wall stays a while before it goes dark": [back.to, finale.from],
    "the words under it are gone when the last quote comes forward": [told.to, finale.from + 0.001],
    "the last quote is alone before the page goes on to the data": [finale.to, end],
  };
  for (const [step, [before, after]] of Object.entries(steps)) assert.ok(before < after, step);
  for (const { from, to } of Object.values(flight)) assert.ok(from === undefined || from < to);
  assert.deepEqual(rests, rests.toSorted((a, b) => a.from - b.from));
  // Three to four screens of scrolling, or close to it.
  assert.ok(end > 3 && end < 4.2);
});

test("the mouse only points at a quote once it moves, not when the wall lands under it", () => {
  const at = (clientX, clientY) => ({ clientX, clientY });
  const mouse = createMouse();
  mouse.rest();
  assert.equal(mouse.moved(at(760, 430)), false, "it hasn't been seen before, so this is where it's resting");
  assert.equal(mouse.moved(at(762, 431)), false, "a nudge doesn't count");
  assert.equal(mouse.moved(at(765, 432)), true);
  assert.equal(mouse.moved(at(760, 430)), true, "after that it can go anywhere");

  mouse.see(at(760, 430));
  mouse.rest();
  assert.equal(mouse.moved(at(760, 430)), false, "the wall came back, so it has to move again");
  assert.equal(mouse.moved(at(300, 200)), true, "one jump is enough");
});
