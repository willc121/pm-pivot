import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { extname } from "node:path";
import { mock, test } from "node:test";

// These files import each other without ".ts", and the route uses "@/". Node can't do either by itself.
const source = new URL("../../../", import.meta.url).href;
registerHooks({
  resolve(name, from, next) {
    const path = name.startsWith("@/") ? source + name.slice(2) : name;
    return next(path !== name || (name[0] === "." && !extname(name)) ? `${path}.ts` : name, from);
  },
});
const { tell, toSeattle, units, write } = await import("./away.ts");
const { widthOf } = await import("./digits.ts");
const { plain, shots } = await import("../../../content/about.ts");
const { GET } = await import("../../../app/api/distance/route.ts");

const places = {
  "New York": [40.7128, -74.006],
  London: [51.5074, -0.1278],
  Bellevue: [47.6101, -122.2015],
  Seattle: [47.6062, -122.3321],
  "the far side of the world": [-47.6062, 57.6679],
};
const from = (place) => toSeattle({ latitude: places[place][0], longitude: places[place][1] });
const numbers = (kilometers) => units.map((unit) => write(tell(kilometers, unit).amount));

test("the distance comes out right in miles, kilometers and smoots", () => {
  assert.deepEqual(numbers(from("New York")), ["2,402", "3,866", "2,271,000"]);
  assert.deepEqual(numbers(from("London")), ["4,784", "7,700", "4,524,000"]);
  assert.deepEqual(numbers(from("the far side of the world")), ["12,437", "20,015", "11,761,000"]);
});

test("what it says depends on how far away they are, and on whether anyone knows", () => {
  const say = (kilometers) => units.map((unit) => tell(kilometers, unit).words);
  const smoot =
    "A smoot is 5 feet 7 inches, the height of Oliver Smoot. In 1958, his MIT fraternity brothers used him as a ruler to measure a bridge.";
  assert.deepEqual(say(from("New York")), [
    "miles from you to me in Seattle.",
    "kilometers from you to me in Seattle.",
    `smoots from you to me in Seattle. ${smoot}`,
  ]);
  assert.deepEqual(say(from("Bellevue")), [
    "miles from you to me in Seattle. We’re practically neighbors.",
    "kilometers from you to me in Seattle. We’re practically neighbors.",
    `smoots from you to me in Seattle. ${smoot}`,
  ]);
  assert.match(tell(25 * 1.609, "miles").words, /neighbors/);
  assert.doesNotMatch(tell(25.1 * 1.6094, "miles").words, /neighbors/);
  assert.equal(tell(1.4, "miles").words, "mile from you to me in Seattle. We’re practically neighbors.");
  for (const kilometers of [from("Seattle"), 0.3, 0.7]) {
    assert.deepEqual(numbers(kilometers), ["1", "1", "1,000"], "never a 0");
    assert.deepEqual(say(kilometers), [
      "mile from you to me in Seattle. We’re practically neighbors.",
      "kilometer from you to me in Seattle. We’re practically neighbors.",
      `smoots from you to me in Seattle. ${smoot}`,
    ]);
  }
  assert.deepEqual(numbers(null), ["2,484", "3,997", "2,349,000"]);
  assert.deepEqual(say(null), [
    "miles from MIT to Seattle, where I live now.",
    "kilometers from MIT to Seattle, where I live now.",
    `smoots from MIT to Seattle, where I live now. ${smoot}`,
  ]);
});

test("the widest number still fits on the narrowest phone, at a size worth looking at", () => {
  const widest = Math.max(...Array.from({ length: 11762 }, (_, i) => widthOf(i * 1000)));
  assert.ok((320 - 40) / widest > 56, `${widest} ems`);
});

const ask = (headers) => GET(new Request("https://www.willchung.io/api/distance", { headers }));
const at = ([latitude, longitude]) => ({
  "x-vercel-ip-latitude": String(latitude),
  "x-vercel-ip-longitude": String(longitude),
  "x-vercel-ip-city": "Somewhere",
});

test("the route only says how far, keeps nothing, and lets nothing else keep it", async () => {
  const logged = ["log", "info", "warn", "error"].map((how) => mock.method(console, how, () => {}));
  for (const [headers, kilometers] of [
    [at(places["New York"]), 3865.5],
    [at(places.Seattle), 0],
    [{}, null],
    [{ "x-vercel-ip-latitude": "40.7" }, null],
    [at(["", ""]), null],
    [at(["north", "west"]), null],
    [at([91, 0]), null],
    [at([0, 0]), null],
    [at([0, -78.5]), 6771.6],
  ]) {
    const answer = await ask(headers);
    assert.equal(await answer.text(), JSON.stringify({ kilometers }));
    for (const name of ["Cache-Control", "CDN-Cache-Control", "Vercel-CDN-Cache-Control"])
      assert.match(answer.headers.get(name), /\bno-store\b/, name);
  }
  assert.deepEqual(logged.map(({ mock }) => mock.callCount()), [0, 0, 0, 0]);
  mock.restoreAll();
});

test("every photo is there in every size, nothing else is, and none of them say where they were taken", () => {
  const folder = new URL("../../../../public/about/", import.meta.url);
  const wanted = [...shots, plain.wide, plain.tall].flatMap(({ file, widths }) => widths.map((width) => `${file}-${width}.avif`));
  const phones = shots.flatMap(({ phone }) => (phone ? [`${phone.file}.avif`] : []));
  assert.deepEqual(readdirSync(folder).sort(), [...new Set([...wanted, ...phones])].sort());
  for (const name of readdirSync(folder)) {
    // Everything about a photo comes before the photo itself.
    const bytes = readFileSync(new URL(name, folder)).toString("latin1");
    assert.doesNotMatch(bytes.slice(0, bytes.indexOf("mdat")), /Exif|GPS|xmp|mime/i, name);
  }
});

test("coming back to the window isn't the same as tabbing to something in it, or finding it", async () => {
  const [photo, found] = [1, 2].map(() => ({ matches: (rule) => rule === ":focus-visible" }));
  globalThis.window = new EventTarget();
  globalThis.document = { activeElement: photo };
  const { isReturning, tabbedTo } = await import("../focus.ts");
  const now = () => [tabbedTo(document.activeElement), isReturning()];
  assert.deepEqual(now(), [true, false]);
  window.dispatchEvent(new Event("blur"));
  window.dispatchEvent(new Event("focus"));
  assert.deepEqual(now(), [false, true], "the browser is only giving the focus back");
  await new Promise((done) => setTimeout(done));
  assert.deepEqual(now(), [true, false], "the next Tab counts");
  window.dispatchEvent(new Event("blur"));
  document.activeElement = found;
  window.dispatchEvent(new Event("focus"));
  assert.deepEqual(now(), [true, false], "closing the find bar gives it to what was found");
  window.dispatchEvent(new Event("pagehide"));
  window.dispatchEvent(new Event("focus"));
  assert.deepEqual(now(), [false, true], "Forward brought the page back, and Firefox never sent a blur");
  delete globalThis.window;
  delete globalThis.document;
});
