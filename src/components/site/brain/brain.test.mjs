import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { promises, said } from "../../../content/second-brain.ts";
import { scenes, steps } from "./steps.ts";
import { readWeb } from "./web.ts";

const content = (name) => readFileSync(new URL(`../../../content/${name}`, import.meta.url));
const file = JSON.parse(content("web.json"));
const web = readWeb(file);

/** The only notes that may be named. */
const TOPICS = [
  "A charity 5K",
  "Acronyms I’ve had to look up",
  "How I write my newsletter",
  "How Windows 365 works",
  "Microsoft Ignite 2026",
  "Microsoft Intune",
  "My daily notes",
  "My work calendar",
  "Quantum-safe encryption",
  "The index",
  "What my job is",
  "Windows App",
  "Windows security baselines",
  "Workplace Ninja Summit 2026",
];

test("the 15 messages are still exactly what he said, and five of them are promises", () => {
  // They were checked against the originals, so this only changes if they're checked again.
  const checked = "f0d9e81ceb3bd5969a7eed6713bc779cd6e3fdb493de8b4fcc9324b2dd631809";
  assert.equal(createHash("sha256").update(content("said.json")).digest("hex"), checked);
  assert.equal(said.length, 15);
  assert.deepEqual(
    promises.map((i) => said[i].on),
    ["2026-11-10", "2026-11-23", "2026-11-24", "2026-11-25", "2026-12-14"],
  );
  // Each card says the tool found "it", so each one has to be a single to-do.
  assert.ok(promises.every((i) => said[i].promise.todos === 1));
});

test("every message has the daily note for its day to go to", () => {
  for (const { on } of said) assert.equal(file.days[web.on(on)], on);
});

test("no note is named except the 14 topics", () => {
  const { names, days, colors, dots, links, ...rest } = file;
  assert.deepEqual(rest, {});
  assert.ok([...dots, ...links].flat().every(Number.isFinite));
  assert.deepEqual(Object.values(names).toSorted(), TOPICS);
  for (const day of Object.values(days)) assert.match(day, /^2026-\d\d-\d\d$/);
  for (const color of colors) assert.match(color, /^#[0-9a-f]{6}$/);
  for (let dot = 0; dot < web.count; dot++) {
    const { title } = web.tell(dot);
    if (names[dot]) assert.equal(title, names[dot]);
    else if (days[dot]) assert.match(title, /^My notes from [A-Z][a-z]+ \d{1,2}, 2026$/);
    else assert.equal(title, "A note I can’t show");
  }
});

test("the story goes in order", () => {
  assert.deepEqual(
    steps.map(({ name }) => name),
    ["lead", "wall", "result", "web", "question", "wrong", "tool", "promises", "learned", "explore"],
  );
  steps.forEach(({ name, at, drawn, leaves }, i) => {
    assert.ok(at <= drawn && drawn < leaves, name);
    if (i) assert.ok(steps[i - 1].leaves < at, `${name} waits for the one before it`);
  });
  const [, wall, result, , , wrong, tool, promised, learned] = steps;
  const { messages, hush, shrink, fly, gather, dark, read, lights, count, whole } = scenes;
  const order = {
    "every message is up before anyone has to choose": [messages.to, wall.leaves],
    "the rest go quiet only once the visitor moves on": [wall.leaves, hush.from],
    "the messages stay until the result has been read": [result.leaves, shrink.from + 0.001],
    "they're dots before they fly": [shrink.from, fly.from],
    "they land before the whole web is in": [fly.to, gather.to],
    "it only goes dark once they've read what went wrong": [wrong.leaves, dark.from + 0.001],
    "it's dark before they've read about August": [dark.to, tool.drawn],
    "nothing he said later lights up while it's about August": [tool.leaves, read.from],
    "it goes through the messages before it finds the promises": [read.to, lights.from + 0.001],
    "the promises stay until the visitor moves on": [promised.leaves, count.from],
    "everything is counted before the color comes back": [learned.leaves, whole.from + 0.001],
  };
  for (const [what, [before, after]] of Object.entries(order)) assert.ok(before < after, what);
});
