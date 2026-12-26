import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { extname } from "node:path";
import { test } from "node:test";
import { promises, said } from "../../../content/second-brain.ts";
import { scenes, steps } from "./steps.ts";
import { readWeb } from "./web.ts";

// These files import each other without ".ts", which Node can't do by itself.
registerHooks({ resolve: (name, from, next) => next(name[0] === "." && !extname(name) ? `${name}.ts` : name, from) });
const { closeUp, makeRoom } = await import("./closeup.ts");
const { seat, sidesOf } = await import("./names.ts");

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

test("all 14 titles have room on a phone, and most on a tiny screen, at least 12 pixels apart and clear of the words", () => {
  for (const [w, h, most] of [[360, 740, 14], [390, 844, 14], [430, 932, 14], [240, 480, 9]]) {
    const [scale, size] = [w * 0.00073, Math.max(11, w * 0.032)];
    // Letters are about half as wide as they're tall.
    const names = web.names.map(({ name }) => ({ wide: name.length * size * 0.47, tall: size }));
    const spots = web.names.map(({ dot }) => [w / 2 + (web.x[dot] - 138) * scale, h * 0.42 + (web.y[dot] + 50) * scale, 5]);
    const clear = ([left, top, right, bottom]) => left > 8 && right < w - 8 && top > 100 && bottom < h - 200;
    const boxes = seat(names, spots, clear).flatMap((side, i) => (side < 0 ? [] : [sidesOf(names[i], spots[i])[side]]));
    assert.ok(boxes.length >= most, `${boxes.length} titles have a place at ${w}x${h}`);
    boxes.forEach((a, i) => {
      assert.ok(clear(a));
      for (const b of boxes.slice(0, i)) assert.ok(Math.max(a[0] - b[2], b[0] - a[2], a[1] - b[3], b[1] - a[3]) >= 12 - 1e-6);
    });
  }
});

/** The notes for his question, the wrong answer and the second tool. */
const MOMENTS = ["2026-05-05", "2026-05-28", "2026-08-05"];
const linksOf = (note) => web.beside[note].map((other) => [web.x[other] - web.x[note], web.y[other] - web.y[note]]);
/** Whether a box next to a note, which is at 0, 0, covers any of its links. */
const covers = ([left, top, right, bottom], ends) =>
  ends.some(([x, y]) => Array.from({ length: 101 }, (_, i) => i / 100).some((t) => x * t > left && x * t < right && y * t > top && y * t < bottom));

test("the notes for his three moments fit on the screen with everything they link to, and the label covers none of it", () => {
  for (const day of MOMENTS)
    for (const room of [{ wide: 351, tall: 212 }, { wide: 336, tall: 404 }, { wide: 366, tall: 498 }]) {
      const ends = linksOf(web.on(day));
      const { scale, label, note: at } = closeUp({ wide: 156, tall: 86, radius: 6 }, ends, room, 0.4);
      const [left, top, right, bottom] = label;
      for (const [x, y] of [...ends.map(([x, y]) => [x * scale, y * scale]), [left, top], [right, bottom]]) {
        assert.ok(Math.abs(at[0] + x) <= room.wide / 2 && Math.abs(at[1] + y) <= room.tall / 2, `${day} is all there`);
      }
      assert.ok(!covers(label, ends.map(([x, y]) => [x * scale, y * scale])), `the label for ${day} covers no links`);
    }
});

test("on wide screens the label stays on the screen and clear of the words, and covers no links", () => {
  // For each of the three moments: how close the web is, where the note is, and where the words are.
  const screens = {
    "720x788": [
      [0.223, [547, 431], [[18, 590, 534, 724], [20, 743, 399, 766]]],
      [0.179, [530, 436], [[19, 618, 686, 729], [20, 743, 470, 766]]],
      [0.266, [482, 398], [[18, 590, 446, 724], [20, 743, 448, 766]]],
    ],
    "740x280": [
      [0.137, [530, 163], [[20, 173, 278, 240], [21, 246, 355, 266]]],
      [0.109, [511, 166], [[20, 175, 393, 267], [440, 226, 719, 266]]],
      [0.149, [459, 150], [[20, 173, 234, 240], [21, 246, 398, 266]]],
    ],
    "800x600": [
      [0.248, [608, 341], [[20, 406, 536, 540], [22, 555, 401, 578]]],
      [0.199, [589, 347], [[21, 430, 688, 541], [22, 555, 472, 578]]],
      [0.295, [536, 303], [[20, 406, 448, 540], [22, 555, 450, 578]]],
    ],
    "900x700": [
      [0.279, [684, 396], [[24, 527, 413, 628], [25, 645, 426, 669]]],
      [0.223, [663, 403], [[24, 560, 468, 669], [545, 621, 831, 669]]],
      [0.332, [603, 351], [[24, 527, 346, 628], [25, 645, 478, 669]]],
    ],
    "1024x768": [
      [0.318, [778, 437], [[27, 577, 469, 692], [29, 710, 430, 734]]],
      [0.254, [754, 444], [[28, 641, 595, 734], [665, 686, 951, 734]]],
      [0.378, [686, 383], [[27, 577, 393, 692], [29, 710, 482, 734]]],
    ],
  };
  for (const [size, moments] of Object.entries(screens)) {
    const [w, h] = size.split("x").map(Number);
    moments.forEach(([scale, [x, y], words], i) => {
      const what = `the label for ${MOMENTS[i]} at ${size}`;
      const label = h < 500 ? { wide: 156, tall: 86, radius: 6 } : { wide: [228, 238, 250][i], tall: 64, radius: 8 };
      const ends = linksOf(web.on(MOMENTS[i])).map(([x, y]) => [x * scale, y * scale]);
      // The web moves in a little and back out all the time.
      const notes = [1, 1.04].map((closer) => [w / 2 + (x - w / 2) * closer, h / 2 + (y - h / 2) * closer]);
      const { box, move } = makeRoom(label, ends, notes, [12, 76, w - 12, h - 12], words, [w * 0.22, h * 0.22]);
      for (const note of notes) {
        const [left, top, right, bottom] = box.map((side, k) => side + note[k % 2] + move[k % 2]);
        assert.ok(left >= 12 && top >= 76 && right <= w - 12 && bottom <= h - 12, `${what} is on the screen`);
        assert.ok(words.every((other) => right <= other[0] || left >= other[2] || bottom <= other[1] || top >= other[3]), `${what} is clear of the words`);
      }
      assert.ok(!covers(box, ends), `${what} covers no links`);
    });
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
