import { clamp, isStill, onFrame, TOUCH } from "../frame";
import { createPlayer } from "../scroll/timeline";
import { COPY, END, LAND, lines, pose, READY, standOn, type Camera } from "./camera";
import { createCollage } from "./collage";
import { createReceiver, sealOlder, sealSafe } from "./crypto";
import { flight } from "./flight";
import { ADVANCE, ASPECT, LIFT, scrambled, symbol } from "./letters";
import { ease, luck, mix, ramp } from "./math";
import { attempt, createPlay, saveEveryoneElse, type Play } from "./play";
import { createStory, dots } from "./story";
import { FIRST, LAST, nearestPicture, timeline } from "./timeline";
import { createTyping } from "./typing";
import { BONE, NIGHT, SIGNAL, type Point, type View } from "./view";
import { createWall, type Wall } from "./wall";

const PRIVATE = "Nothing you type leaves this page.";
/** How long the older side takes to open, in seconds. */
const OPENS = 2.6;

/**
 * Runs the whole page: the message, the wall it gets saved in, the years, the real quotes that come after, and the data.
 * Nothing the visitor types is stored or sent anywhere. Returns a way to stop.
 */
export function startDemo(root: HTMLElement) {
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const [layer, demo, ground, voices, data] = [".harvest-canvas", ".harvest-demo", ".harvest-ground", ".harvest-voices", ".harvest-data"].map(
    (name) => find(name),
  );
  const message = find<HTMLTextAreaElement>(".harvest-start textarea");
  const [ask, intro, hint] = [".harvest-ask", ".harvest-intro", "#harvest-private"].map((name) => find(name));
  const [line, yours, status] = [".harvest-line", ".harvest-yours", ".harvest-status"].map((name) => find(name));
  const notes = [...root.querySelectorAll<HTMLElement>(".harvest-note")];
  const [wait, yearText, waiting, caught, next] = [".harvest-wait", ".harvest-year", "[data-says=waiting]", "[data-says=caught]", ".harvest-next"].map(
    (name) => find(name),
  );
  const [slider, thumb] = [".harvest-slider", ".harvest-thumb"].map((name) => find(name));
  const ticks = [...slider.querySelectorAll<HTMLElement>("i")];
  const range = find<HTMLInputElement>(".harvest-slider input");
  const real = find<HTMLDialogElement>("dialog");

  const still = isStill();
  const hovers = window.matchMedia("(hover: hover)");
  const touch = window.matchMedia(TOUCH);
  const mono = getComputedStyle(message).fontFamily;
  const listening = new AbortController();
  const { signal } = listening;

  const surface = document.createElement("canvas");
  const sheet = document.createElement("canvas");
  layer.append(surface, sheet);
  const words = sheet.getContext("2d")!;
  const typing = createTyping(message, mono, still);
  /** Without motion the quotes are simply a wall on the page. */
  const collage = still ? null : createCollage(voices, signal);
  const story = createStory(root);
  let wall: Wall | null = null;
  let play: Play | null = null;
  /** The work of saving everyone else's messages, while there's some left. */
  let saving: Generator<void, void> | null = null;
  /** The size of screen that was done for. */
  let savedFor = "";
  let view: View;
  /** Where the data starts, in screens. */
  let dataAt = 0;
  /** Where the page is in the timeline. On a touch screen it plays at its own pace. */
  const player = createPlayer(timeline);
  let timer = 0;

  const state = {
    at: "typing" as "typing" | "shot" | "waiting" | "rewind",
    /** The browser's clock, in seconds. */
    now: 0,
    /** Seconds into the shot, and how fast it's running. Playing again runs it backwards. */
    clock: 0,
    pace: 1,
    settled: 0,
    phase: 0,
    value: FIRST,
    thumb: FIRST,
    year: FIRST,
    past: false,
    played: false,
    plays: 0,
    restless: 0,
    hush: 0,
    /** Seconds since the attempt on each side, and what came out. */
    wave: [0, 0],
    opened: [null, null] as (string[] | null)[],
  };

  /** Where everything sits, in CSS pixels. */
  function measure() {
    const [w, h, H] = [demo.clientWidth, demo.clientHeight, layer.clientHeight];
    const dpr = Math.min(devicePixelRatio || 1, w < 700 ? 3 : 2, sharpest);
    const snap = (length: number) => Math.round(length * dpr) / dpr;
    const short = h < 500;
    const stacked = w / h < 0.95 || (w < 700 && !short);
    const bar = parseFloat(getComputedStyle(root).getPropertyValue("--bar"));
    const edge = clamp(w * 0.028, 20, 56);
    const cell = snap(stacked ? clamp(w / 60, 6.2, 9) : clamp(w / 180, 6.4, 14));
    const row = snap(cell * ASPECT);
    const full = short || (stacked && w < 700 && h < 800);
    const ceiling = full ? 0 : bar;
    const floor = h - wait.offsetHeight;
    const middle = (ceiling + floor) / 2;
    const seam = stacked ? middle : w / 2;
    const spots: Point[] = stacked
      ? [[w / 2, (ceiling + middle) / 2], [w / 2, (middle + floor) / 2]]
      : [[w / 4, middle + 4], [(w * 3) / 4, middle + 4]];

    // Pinching to zoom shrinks the visible part too, but only a keyboard does it without zooming.
    const seen = window.visualViewport;
    const keyboard = seen && seen.scale < 1.05 ? Math.max(0, h - seen.height - seen.offsetTop) : 0;
    demo.style.setProperty("--keyboard", `${keyboard}px`);
    demo.toggleAttribute("data-tight", keyboard > 120);
    const top = stacked ? clamp(h * 0.17, bar + 58, 170) : Math.max(h * 0.255, bar + (short ? 42 : 62));
    // The message needs room for two lines above the page's name.
    demo.removeAttribute("data-small");
    demo.toggleAttribute("data-small", intro.offsetTop - top < 72);
    // On the shortest screens a long message gets smaller letters, so it stays off the page's name.
    const space = intro.offsetTop - top;
    const height = Math.max(60, Math.min(90, space - 12), space - (stacked ? 24 : 36));
    const type = { top, width: w - edge * 2, height, largest: clamp(w * 0.0975, 34, h * 0.19), smallest: 20 };
    Object.assign(message.style, { top: `${top}px`, height: `${height}px` });
    ask.style.top = `${top - (stacked || short ? 38 : 48)}px`;

    view = { w, h, H, dpr, bar, full, edge, stacked, cell, row, ceiling, floor, seam, spots, type, mono };
    const [across, down] = [Math.round(w * dpr), Math.round(H * dpr)];
    for (const canvas of [surface, sheet]) {
      if (canvas.width !== across || canvas.height !== down) [canvas.width, canvas.height] = [across, down];
    }
    dataAt = data.offsetTop / H;
    wall?.sharpen(Math.round(cell * dpr), Math.round(row * dpr));
    typing.measure(type);
    if (play) settle(play);
    story.from = null;
    story.measure(view);
    collage?.measure({ w, h, bar });
    redraw();
  }

  /** Sizes the message for the wall, and leaves room around it for its two lines of small print. */
  function settle(play: Play) {
    const { w, h, cell, row, ceiling, floor, stacked, spots, edge } = view;
    const { block } = play;
    // Room for its labels, and for a few of the wall's lines above and below.
    const short = h < 500;
    const label = short ? 21 : stacked ? 29 : 34;
    const tall = stacked ? (floor - ceiling) / 2 : floor - ceiling;
    // On phones, how many of those lines it covers on each side of its middle: all but about three, or as few as it can.
    const covers = Math.max(Math.floor(tall / row / 2 - 2.5), Math.ceil((label + 3) / row + block.rows / 2));
    const room = stacked
      ? [w * 0.84, 2 * (covers * row - 3 - label)]
      : [w * 0.31, tall - 2 * label - (short ? 4 : 8) * row];
    const largest = clamp(Math.min(room[0] / (block.columns * cell), room[1] / (block.rows * row)), 1, 3.1);
    // A whole number of the wall's letters on either side of its middle, so their edges line up.
    const grow = Math.max(2, Math.floor((largest * block.columns) / 2) * 2) / block.columns;
    const [width, height] = [block.columns * cell * grow, block.rows * row * grow];
    const small = Math.max(...notes.map((note) => (note.firstElementChild as HTMLElement).offsetWidth));
    const box = [Math.max(width, small), height + 2 * label];
    const flush = stacked || width >= small;
    const left = flush ? width / 2 : box[0] / 2;
    play.grow = grow;
    play.spots = stacked ? spots.map(([, y]) => [edge + width / 2, y]) : spots;
    notes.forEach((note, side) => {
      const [x, y] = play.spots[side];
      Object.assign(note.style, {
        width: `${box[0]}px`,
        height: `${box[1]}px`,
        alignItems: flush ? "flex-start" : "center",
        transform: `translate(${Math.round(x - left)}px, ${Math.round(y - box[1] / 2)}px)`,
      });
    });
    play.hole = [stacked ? 256 : Math.ceil((box[0] / 2 + 14) / cell), Math.ceil((box[1] / 2 + 3) / row)];
    const tight: Point = [Math.ceil(block.columns / 2) + 2, Math.ceil(block.rows / 2) + 1];
    const size = [...play.hole, ...tight, w, stacked, cell].join();
    if (!wall || savedFor === size) return;
    savedFor = size;
    saving = saveEveryoneElse(play, tight, view, wall);
    if (state.at !== "shot" || state.clock > 1.8 || still) work(Infinity);
  }

  /** Does some of that work. It has to be finished before the wall comes into view. */
  function work(limit: number) {
    const start = performance.now();
    while (saving && performance.now() - start < limit) {
      if (!saving.next().done) continue;
      saving = null;
      // The size of the screen changed after the year came, so try the new copies too.
      if (state.past) state.opened = attempt(play!, wall, mono);
    }
  }

  const say = (text: string) => (status.textContent = text);

  function send() {
    if (state.at !== "typing") return;
    play = createPlay(typing.take());
    savedFor = "";
    Object.assign(state, { at: "shot", clock: 0, pace: state.plays++ ? 1.35 : 1, settled: 0, value: FIRST, thumb: FIRST });
    Object.assign(state, { past: false, wave: [0, 0], opened: [null, null] });
    setYear(FIRST);
    settle(play);
    demo.dataset.at = "shot";
    message.blur();
    say(lines.slice(0, 3).map(({ words }) => words).join(" "));
    redraw();
  }

  function setYear(year: number) {
    state.year = year;
    yearText.textContent = String(year);
    range.setAttribute("aria-valuetext", String(year));
    const past = !!play && year >= play.breaks;
    if (play && past !== state.past) {
      state.past = past;
      if (past) {
        state.opened = attempt(play, wall, mono);
        if (!still) yearText.animate([{ color: SIGNAL }, { color: SIGNAL, offset: 0.25 }, { color: BONE }], 1300);
        if (!state.played) {
          window.clearTimeout(timer);
          timer = window.setTimeout(finish, still ? 0 : 1500);
        }
        say(
          `${year}. Nobody knows what year this could happen, so this page picked ${play.breaks} at random. The copy sent with older encryption reads: “${state.opened[0]?.join("")}” The copy sent with post-quantum encryption is still scrambled.`,
        );
      } else {
        state.wave[1] = 0;
        say(`${year}. Both copies are scrambled.`);
      }
    }
    refresh();
  }

  /** They've seen how it ends, so the panel offers what's next. */
  function finish() {
    state.played = true;
    refresh();
  }

  /** Everything the panel says. */
  function refresh() {
    const { past, played, year } = state;
    notes.forEach((note, side) => {
      const open = past && !!state.opened[side];
      note.toggleAttribute("data-open", open);
      if (past) note.lastElementChild!.textContent = open ? "Now they can read it." : "They still can’t read it.";
    });
    waiting.toggleAttribute("data-off", past);
    caught.toggleAttribute("data-off", !past);
    if (play && past) caught.querySelector("b")!.textContent = String(play.breaks);
    next.toggleAttribute("data-off", !played);
    for (const tick of ticks) {
      const at = Number(tick.dataset.at);
      tick.toggleAttribute("data-past", at <= year);
      if (!past || at !== play?.breaks) continue;
      // Once the year has gone past it, the mark says which year it was.
      tick.dataset.found = year > at ? "passed" : (tick.dataset.found ?? "");
    }
  }

  function setValue(value: number, finished = false) {
    state.value = clamp(finished ? Math.round(value) : value, FIRST, LAST);
    range.value = String(state.value);
    if (Math.abs(state.value - FIRST) > 0.2) slider.dataset.moved = "";
    const year = Math.round(state.value);
    if (year !== state.year) setYear(year);
    redraw();
  }

  /** The camera has stopped, and it's the visitor's turn. */
  function arrive() {
    state.at = "waiting";
    state.clock = END;
    demo.dataset.at = "waiting";
    demo.dataset.ready = "";
    wait.inert = false;
    say(`One copy was sent with older encryption, and one with post-quantum encryption. ${waiting.textContent} Move the year forward.`);
    if (document.activeElement === document.body || document.activeElement === message) range.focus({ preventScroll: true });
  }

  /** Backs the camera into an empty line. */
  function playAgain() {
    if (state.at !== "waiting") return;
    Object.assign(state, { at: "rewind", settled: 0 });
    demo.dataset.at = "rewind";
    delete demo.dataset.ready;
    wait.inert = true;
    hint.textContent = PRIVATE;
    typing.clear(state.now);
    redraw();
  }

  function startTyping() {
    play = null;
    Object.assign(state, { at: "typing", clock: 0, value: FIRST, past: false, wave: [0, 0], opened: [null, null] });
    range.value = String(FIRST);
    delete slider.dataset.moved;
    for (const tick of ticks) delete tick.dataset.found;
    setYear(FIRST);
    demo.dataset.at = "typing";
    typing.clear(state.now);
    measure();
    if (hovers.matches) message.focus({ preventScroll: true });
    else demo.focus({ preventScroll: true });
  }

  /** The visitor's message on one side. */
  function drawMessage({ letters, block, from, mine }: Play, side: number, camera: Camera) {
    const { sealed } = mine.saved[side];
    const cell = camera.size * camera.grow;
    const row = camera.row * camera.grow;
    const em = cell / ADVANCE;
    const whole = camera.done ? Math.round : (x: number) => x;
    const [left, top] = [whole((-block.columns * cell) / 2), whole((-block.rows * row) / 2)];
    const [t, wave, read] = [state.clock, state.wave[side], state.opened[side]];
    const fade = state.at === "rewind" ? ramp(t, 0.7, 2.4) : 1;
    standOn(words, camera, camera.at[side]);

    // Too small to read from here, so it's drawn as the bright mark it would be.
    const mark = 1 - ramp(em / view.dpr, 3.2, 6.5);
    if (mark > 0) {
      words.fillStyle = SIGNAL;
      words.globalAlpha = mark * fade;
      const widths = Array<number>(block.rows).fill(0);
      for (const { row: r, column, wide } of letters) if (column < block.columns) widths[r] = Math.max(widths[r], column + wide);
      const thick = Math.max(row * 0.6, (3.2 * view.dpr) / camera.tilt[1] / block.rows);
      widths.forEach((count, r) => words.fillRect(left, top + (r + 0.5) * row - thick / 2, count * cell, thick));
    }

    const picked = state.at === "shot" && t < COPY[2] ? ease(ramp(t, COPY[0], COPY[1])) * 1.001 : 0;
    words.font = `${em}px ${mono}`;
    letters.forEach((letter, i) => {
      if (letter.column >= block.columns) return;
      const order = letters.length > 1 ? i / (letters.length - 1) : 0;
      const [x, y] = [left + letter.column * cell, top + letter.row * row];
      let color = BONE;
      let alpha = fade * (1 - mark);
      let c: string | null = null;
      let encrypted = true;
      if (state.at === "shot" && t < 0.34 + order * 0.72) {
        encrypted = false;
        if (t < order * 0.5) {
          c = letter.c;
          alpha = mix(from, 1, ramp(t, 0, 0.2));
        }
      }
      // Both sides start the same way.
      if (wave > 0) {
        const lands = 0.32 + order * 0.32;
        const drops = 0.5 + luck(i, 5) * 0.42;
        if (read || wave < drops) [color, encrypted] = [SIGNAL, false];
        if (read && wave > lands) c = read[i] ?? "";
      }
      if (picked > order) {
        // The way text looks when someone selects it to copy it.
        words.fillStyle = BONE;
        words.globalAlpha = 1;
        words.fillRect(x - 0.5, y + row * 0.05, letter.wide * cell + 1, row * 0.9);
        color = NIGHT;
      }
      words.fillStyle = color;
      words.globalAlpha = alpha;
      if (c !== null) return words.fillText(c, x, y + em * LIFT);
      for (let j = 0; j < letter.wide; j++) {
        let shown = symbol();
        if (encrypted) {
          const beat = Math.floor(state.phase * 0.8 + ((i * 7 + j * 3) % 11) * 0.31);
          const roll = luck(i * 31 + j, beat);
          const moves = !still && state.at !== "shot" && roll < mix(0.05, 0.8, state.restless);
          shown = scrambled(sealed, letter.byte + j, moves ? 1 + (Math.floor(roll * 7919) % (sealed.length - 1)) : 0);
        }
        words.fillText(shown, x + j * cell, y + em * LIFT);
      }
    });
    words.globalAlpha = 1;
  }

  /** How many places the wide shot looks at for each pixel, and how sharp everything is. Both drop if the machine can't keep up. */
  let detail = 4;
  let sharpest = Infinity;
  /** Whether the wall has already been wiped. */
  let wiped = false;

  function drawDemo() {
    if (!play) {
      typing.draw(words, view, state.now);
      wall?.clear();
      return;
    }
    const { w, h, bar, full, dpr, cell, stacked, ceiling, floor } = view;
    const camera = pose(view, play, state.clock, state.settled, detail);
    const half = (floor - ceiling) / 2;
    const reach = stacked ? Math.hypot(w / 2, half / 2) : Math.hypot(w / 4, half * 1.1);
    wall?.draw({
      uDpr: dpr,
      uCell: [camera.size, camera.row],
      uNear: cell * dpr,
      uAt: camera.at,
      uMiddle: camera.middle,
      uTilt: camera.tilt,
      uSpin: camera.spin,
      uLens: camera.lens,
      uStacked: stacked ? 1 : 0,
      uSeam: [camera.seam, camera.gap],
      uOpen: camera.land,
      uReveal: camera.reveal,
      uLight: camera.light,
      uTime: still ? 0 : state.now % 4096,
      uPhase: still ? 0 : state.phase,
      uRestless: still ? 0 : state.restless,
      uHush: still ? 0 : state.hush,
      uWave: state.wave,
      uOpened: state.opened.map((read) => (read ? 1 : 0)),
      uReach: reach * dpr,
      uExact: camera.exact,
      uSamples: camera.samples,
      uHole: play.hole,
      uClear: camera.clear,
      uGone: gone,
      // It darkens behind the header, and before it reaches the panel.
      uFade: [
        full ? -2 : bar * 0.55 * dpr,
        full ? -1 : (bar + (stacked ? 10 : 34)) * dpr,
        mix(h * 0.74, floor - (stacked ? 34 : 84), camera.land) * dpr,
        mix(h * 0.97, floor + (stacked ? 2 : 6), camera.land) * dpr,
      ],
    });
    if (camera.land > 0) drawMessage(play, 1, camera);
    drawMessage(play, 0, camera);
    const { e, f } = words.getTransform();
    yours.style.transform = `translate(${e / dpr}px, ${f / dpr - 13}px) translate(-50%, -100%)`;
  }

  /** How far the demo's letters have gone. */
  let gone = 0;
  function draw() {
    words.setTransform(1, 0, 0, 1, 0, 0);
    words.clearRect(0, 0, sheet.width, sheet.height);
    if (gone < 1) drawDemo();
    else if (!wiped) wall?.clear();
    wiped = gone === 1;
    if (gone > 0 && gone < 1) {
      words.setTransform(1, 0, 0, 1, 0, 0);
      words.globalCompositeOperation = "destination-out";
      words.globalAlpha = Math.min(1, gone * 2.2);
      words.fillRect(0, 0, sheet.width, sheet.height);
      words.globalCompositeOperation = "source-over";
      words.globalAlpha = 1;
    }
    story.draw(words, state.now);
  }

  /** The words that come and go with the shot. */
  function cues() {
    const { at, clock, past, wave } = state;
    const cue = at === "shot" ? lines.find(({ from, to }) => clock >= from && clock < to - 0.18) : undefined;
    if (cue && line.textContent !== cue.words) line.textContent = cue.words;
    line.toggleAttribute("data-on", !!cue);
    yours.toggleAttribute("data-on", at === "shot" && clock > 4.25 && clock < LAND[0] + 0.1);
    notes.forEach((note, side) => {
      note.toggleAttribute("data-on", at !== "rewind" && clock > LAND[1] - 0.45);
      note.toggleAttribute("data-said", past && wave[side] > (side ? 1.15 : 0.75));
    });
    if (at === "shot" && clock >= READY && !("ready" in demo.dataset)) {
      demo.dataset.ready = "";
      wait.inert = false;
    }
  }

  /** 0 in 2026, 1 just before the year comes, and calmer after it. */
  const restlessness = () => (!play ? 0 : state.past ? 0.3 : ramp(state.value, FIRST, play.breaks - 0.5) ** 1.4);

  function step(dt: number) {
    const holding = state.past && state.wave[0] < 0.95;
    state.restless += (restlessness() - state.restless) * (1 - Math.exp(-dt / (state.past ? 0.7 : 0.12)));
    state.hush += (Number(holding) - state.hush) * (1 - Math.exp(-dt / (holding ? 0.05 : 0.6)));
    state.phase += dt * mix(2.2, 17, state.restless);
    if (state.at === "typing") return typing.step(dt);
    if (state.at === "shot") {
      work(state.clock < 2.2 ? 3 : Infinity);
      state.clock = Math.min(END, state.clock + dt * state.pace);
      if (state.clock === END) arrive();
    } else if (state.at === "rewind") {
      // The words close up before the camera leaves.
      if (state.wave[0] > 0 && state.opened[0]) state.wave[0] = Math.max(0, Math.min(state.wave[0], 1.6) - dt * 3.4);
      else state.clock = Math.max(0, state.clock - dt * mix(3, 7, Math.sin(Math.PI * clamp(state.clock / END))));
      if (state.clock < 0.9) return startTyping();
    }
    if (state.clock >= LAND[1]) state.settled += dt;
    state.thumb += (state.value - state.thumb) * (1 - Math.exp(-dt / 0.045));
    if (state.at === "waiting") {
      if (state.past) state.wave = state.wave.map((wave) => Math.min(OPENS, wave + dt));
      else state.wave[0] = Math.max(0, Math.min(state.wave[0], 1.75) - dt * 2.5);
      if (!state.past && state.wave[0] === 0) state.opened = [null, null];
    }
  }

  function placeThumb() {
    const along = (state.thumb - FIRST) / (LAST - FIRST);
    thumb.style.transform = `translateX(${(along * (slider.clientWidth - 16)).toFixed(2)}px)`;
  }

  /** How far the story has come. It eases, so a mouse wheel's steps don't show. */
  let progress = 0;
  let away = false;
  /** `place` is where the story should be by now. */
  function follow(scroll: number, place = NaN, dt = 0) {
    // Without motion only the data is a story. The quotes are a wall on the page above it, as tall as they need.
    const starts = touch.matches ? timeline.find(flight.end) : flight.end;
    const into = scroll / view.H - dataAt;
    const goal = still ? (touch.matches ? timeline.read(starts + into) : starts + into) : place;
    progress = still || Math.abs(goal - progress) > 1.6 ? goal : goal + (progress - goal) * Math.exp(-dt / 0.075);
    if (Math.abs(goal - progress) < 2e-4) progress = goal;
    // The data shows from under the quotes, so it has to be there already. Its rows wait until their names are in place.
    const at = !still ? progress - flight.end : into < -1.1 ? 0 : into < 0 ? 0.69 : nearestPicture(progress - flight.end);
    const t = still ? 0 : progress;
    gone = still ? Number(at > 0) : ramp(t, flight.gone.from, flight.gone.to);
    collage?.draw(t);
    if (at <= 0.02) story.from = null;
    else story.from ??= collage?.scatter(dots.length) ?? null;
    story.update(at, still);
    const past = still ? scroll > 0.98 * view.H : t > 0.22;
    demo.style.opacity = past ? "0" : t > 0 ? clamp(1 - (t - 0.03) / 0.17).toFixed(3) : "";
    demo.toggleAttribute("data-full", view.full && t < 0.08);
    if (past !== away) {
      away = !away;
      // Out of sight is also out of reach, so the arrow keys go back to scrolling.
      demo.style.visibility = away ? "hidden" : "";
    }
    // Nothing to draw once the notes cover it.
    const covered = into > timeline.end[touch.matches ? "touch" : "wheel"] - starts - 0.02;
    layer.style.visibility = covered ? "hidden" : "";
    return covered;
  }

  /** How often this screen refreshes when there's next to nothing to draw. */
  let usual = 1 / 60;
  let slow = 0;
  function keepUp(dt: number) {
    if (state.at === "typing") return void (usual += (clamp(dt, 1 / 144, 1 / 28) - usual) * 0.05);
    slow = dt > usual * 1.45 ? slow + 1 : Math.max(0, slow - 0.34);
    if (slow < 6) return;
    slow = 0;
    const least = Math.min(devicePixelRatio, view.w < 700 ? 2 : 1);
    if (detail > 1 && state.at !== "waiting") detail /= 2;
    else if (view.dpr > least) {
      sharpest = Math.max(least, view.dpr * 0.72);
      measure();
    }
  }

  /** Without motion, nothing moves between one state and the next. */
  let asked = false;
  function redraw() {
    if (!still || asked) return;
    asked = true;
    queueMicrotask(() => {
      asked = false;
      if (signal.aborted) return;
      typing.finish();
      if (state.at === "shot") {
        work(Infinity);
        arrive();
      } else if (state.at === "rewind") startTyping();
      state.settled = 1;
      state.thumb = state.value;
      state.wave = state.past ? [OPENS, OPENS] : [0, 0];
      if (!state.past) state.opened = [null, null];
      cues();
      placeThumb();
      if (!follow(window.scrollY)) draw();
    });
  }

  function takeInput(composing = false) {
    const full = typing.input(state.now, composing);
    const text = full ? "That’s as long as it can be." : PRIVATE;
    if (hint.textContent !== text) hint.textContent = text;
    redraw();
  }

  function listen() {
    const on = <T extends EventTarget, E extends Event>(target: T | null, types: string, heard: (event: E) => void, passive?: boolean) =>
      types.split(" ").forEach((type) => target?.addEventListener(type, heard as EventListener, { signal, passive }));

    on(find("form"), "submit", (event) => {
      event.preventDefault();
      send();
    });
    on(message, "input compositionend", (event: InputEvent) => takeInput(event.isComposing));
    on(message, "keydown", (event: KeyboardEvent) => {
      typing.press(state.now);
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      send();
    });
    on(message, "focus blur", redraw);
    on(document, "selectionchange", redraw);
    on(ground, "click", () => state.at === "typing" && message.focus());

    // Impatient the second time around.
    const hurry = () => {
      if (state.at === "shot" && state.clock > 0.4) state.pace = 3.2;
    };
    on(window, "pointerdown", () => {
      delete demo.dataset.keyboard;
      hurry();
    });
    on(window, "keydown", (event: KeyboardEvent) => {
      demo.dataset.keyboard = "";
      if (!event.repeat && !event.metaKey && !event.ctrlKey && !event.altKey) hurry();
    });

    on(range, "input", () => setValue(range.valueAsNumber));
    on(range, "change", () => setValue(range.valueAsNumber, true));
    const steps: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5, Home: -99, End: 99 };
    on(range, "keydown", (event: KeyboardEvent) => {
      if (!steps[event.key]) return;
      event.preventDefault();
      setValue(Math.round(state.value) + steps[event.key], true);
    });

    /** `grab` gets the press, and returns what year each move after it means. */
    const drag = (el: HTMLElement, grab: (event: PointerEvent) => (event: PointerEvent) => number) => {
      let yearAt: ((event: PointerEvent) => number) | null = null;
      on(el, "pointerdown", (event: PointerEvent) => {
        if (state.at === "shot" && "ready" in demo.dataset) arrive();
        if (state.at !== "waiting" || event.button || !event.isPrimary) return;
        event.preventDefault();
        range.focus({ preventScroll: true });
        yearAt = grab(event);
        el.setPointerCapture(event.pointerId);
        demo.dataset.dragging = "";
        setValue(yearAt(event));
      });
      on(el, "pointermove", (event: PointerEvent) => yearAt && setValue(yearAt(event)));
      on(el, "pointerup pointercancel", () => {
        if (yearAt) setValue(state.value, true);
        yearAt = null;
        delete demo.dataset.dragging;
      });
    };
    drag(slider, (event) => {
      const track = slider.getBoundingClientRect();
      const at = ({ clientX }: PointerEvent) => FIRST + ((clientX - track.left - 8) / (track.width - 16)) * (LAST - FIRST);
      // Picking up the handle doesn't move it. Pressing anywhere else brings it there.
      const off = state.value - at(event);
      const held = (Math.abs(off) / (LAST - FIRST)) * track.width < 30 ? off : 0;
      return (event) => at(event) + held;
    });
    drag(ground, ({ clientX }) => {
      const from = state.value;
      return (event) => from + ((event.clientX - clientX) / (view.w * 0.8)) * (LAST - FIRST);
    });

    on(find(".harvest-again"), "click", playAgain);
    on(find(".harvest-open"), "click", () => {
      real.showModal();
      // Browsers go to the first link, which on phones is further down.
      real.querySelector("h2")!.focus({ preventScroll: true });
      real.scrollTop = 0;
    });
    on(surface, "webglcontextlost", (event) => {
      event.preventDefault();
      wall = null;
    });
    on(surface, "webglcontextrestored", () => {
      wall = createWall(surface, mono);
      savedFor = "";
      measure();
    });
    on(window, "resize", measure);
    on(window.visualViewport, "resize", measure);
    on(touch, "change", measure);
    on(window, "scroll", redraw, true);
  }

  let stop = () => {};
  async function start() {
    // Every file the typeface has, so typing an accent never sends for one.
    const plex = mono.split(",")[0].replace(/["']/g, "");
    const files = Array.from(document.fonts).filter(({ family }) => family.replace(/["']/g, "") === plex);
    await Promise.allSettled(files.map((file) => file.load()));
    if (signal.aborted) return;
    wall = createWall(surface, mono);
    measure();
    refresh();
    // The first time is slow, so get it over with now instead of in the middle of the shot.
    wall?.draw({});
    const { public: to } = createReceiver();
    for (const seal of [sealOlder, sealSafe]) seal(new Uint8Array(64), to);
    listen();
    collage?.listen(() => {
      // The keyboard goes through the quotes on the finished wall.
      const done = (at: number) => at >= flight.back.to && at < flight.told.to;
      // Right after Tab ends a scroll, the wall hasn't caught up with the page.
      if (done(progress) && (still || touch.matches || done(window.scrollY / view.H))) return;
      window.scrollTo({ top: timeline.where(2, touch.matches) * view.H, behavior: "instant" });
      // A swipe that's still playing on a touch screen ends here too, or it would take the wall apart again.
      player({ now: Infinity, dt: 0, scroll: window.scrollY, height: view.H, width: view.w, toolbar: 0 });
      // It's finished right away. Safari is about to scroll to the quote, so that has to be in its place by then.
      progress = timeline.moments[2].at;
      follow(window.scrollY, progress);
    });
    // They may have started before this was ready.
    if (message.value) takeInput();
    const top = window.scrollY < view.h * 0.2;
    if (top && hovers.matches && document.activeElement === document.body) message.focus({ preventScroll: true });
    if (still) return redraw();
    stop = onFrame((tick) => {
      const { now, dt, scroll } = tick;
      state.now = now / 1000;
      const passed = Math.min(dt, 0.05);
      // A little at a time, while there's nothing else to do.
      if (state.at !== "shot") collage?.build(2);
      if (follow(scroll, touch.matches ? player(tick) : scroll / view.H, passed)) return;
      if (!away) {
        keepUp(passed);
        step(passed);
        if (state.at !== "typing") cues();
        placeThumb();
      }
      draw();
    });
  }
  start();

  return () => {
    listening.abort();
    stop();
    collage?.stop();
    window.clearTimeout(timer);
    wall?.release();
    surface.remove();
    sheet.remove();
  };
}
