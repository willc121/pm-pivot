import { promises, said } from "@/content/second-brain";
import { isReturning } from "../focus";
import { clamp, isStill, jump, onFrame, TOUCH } from "../frame";
import { ease, luck, mix, ramp } from "../harvest/math";
import { isPaused } from "../motion";
import { createPlayer } from "../scroll/timeline";
import { curve } from "../stage/terrain/path";
import { closeUp, makeRoom } from "./closeup";
import { meet, placeNames, seat, sidesOf, type Box, type Name, type Spot } from "./names";
import type { Painter } from "./paint";
import { createPull } from "./pull";
import { scenes, step, stepAt, steps, type Step } from "./steps";
import { pinned, timeline } from "./timeline";
import { fitWall } from "./wall";
import { readWeb, type Color, type Web, type WebFile } from "./web";

/** What the visitor has done so far. */
export type State = {
  /** The messages they tapped: the ones that are promises, and the ones that aren't. */
  found: number[];
  wrong: number[];
  /** The promises in the order they come up, and what the visitor said to the first of them. */
  order: number[];
  answers: ("yes" | "no")[];
};
type Camera = { x: number; y: number; scale: number };
type Paint = typeof import("./paint");

/** Which note each of his other moments is on, and how much of the rest of the web is left next to it. */
const CUES: Partial<Record<Step, { day: string; rest: number }>> = {
  question: { day: "2026-05-05", rest: 0.45 },
  wrong: { day: "2026-05-28", rest: 0.3 },
  tool: { day: "2026-08-05", rest: 0.18 },
};
/** Where the web can light up under a pointer. While the promises are up, it's only them. */
const POINTS = new Set<Step>(["lead", "web", "question", "wrong", "tool", "explore"]);
/** How long the web takes to appear, in seconds. */
const OPENS = 1.5;
/** How much closer it gets, over half a minute, before it goes back out just as slowly. */
const BREATH = 0.04;
const DARK = 0.13;
/** What's left of the web while someone points at one part of it. */
const DIM = 0.17;
/** What's left of the web behind the titles, so they're easy to read. It all comes back when someone touches it. */
const QUIET = 0.45;
/** How long the whole web gets to itself before the titles come up, and how long after someone lets go it steps back again. */
const WAITS = 0.5;
const RESTS = 2;
/** How far from a dot still counts, in pixels: for a pointer, and for the tap of a finger. */
const REACH = 6;
const TAP = 22;
/** A pointer this close to a dot is over the web. */
const NEARBY = 40;
/** The five promises light up this long after the words on how the visitor did start to come in, and then this far apart. */
const LANDS = 0.35;
const APART = 0.1;
/** Where the page rests while someone looks around. */
const LAST = steps.length - 1;

/** Goes a little past the end, and comes back. */
const pop = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
const through = ({ from, to }: { from: number; to: number }, s: number) => ramp(s, from, to);

/**
 * Runs the page: where the camera is, what each dot is doing, and what happens when someone points at one or drags it. The
 * words don't wait for the web, which comes in with `load`. Returns a way to stop.
 */
export function createScene(root: HTMLElement, onPick: (message: number) => void) {
  const find = <T extends Element = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const [pane, safe, holder, wall, label] = [".brain-pane", ".brain-safe", ".brain-web", ".brain-wall", ".brain-label"].map((name) => find(name));
  const wire = find<SVGPathElement>(".brain-wire path");
  const cards = find(".brain-card");
  const dialog = find<HTMLDialogElement>(".brain-explore");
  const slot = find(".brain-slot");
  const words = [...root.querySelectorAll<HTMLElement>("[data-step]")];
  /** In the order they're in said.json, wherever they are on the wall. */
  const messages = said.map((_, i) => find(`.brain-wall [data-message="${i}"]`));
  const grids = [...root.querySelectorAll<HTMLElement>(".brain-grid")];
  const canvas = document.createElement("canvas");
  canvas.role = "img";
  canvas.ariaLabel = "My notes as a web of colored dots, with a line between any two that are linked.";
  holder.prepend(canvas);

  const still = isStill();
  const touch = window.matchMedia(TOUCH);
  const play = createPlayer(timeline);
  const listening = new AbortController();
  const { signal } = listening;

  let web: Web | null = null;
  let pull: ReturnType<typeof createPull> | null = null;
  let painter: Painter | null = null;
  let kit: Paint;
  let dots = new Float32Array();
  /** How lit each dot is, because someone is pointing at it or at one it links to. */
  let near = new Float32Array();
  let focus = new Float32Array();
  /** The dots that line up to be counted, and the note for each message's day. */
  let counted: number[] = [];
  let days: number[] = [];
  /** Those same notes, each only once. */
  let spoken: number[] = [];
  let state: State = { found: [], wrong: [], order: [], answers: [] };
  /** How long the words on how they did have been up, in seconds, and how lit each message is because of them. */
  let told = 0;
  const raised = said.map(() => 0);

  let [w, h, H] = [1, 1, 1];
  let shape = "";
  const sharpness = () => Math.min(devicePixelRatio || 1, innerWidth < 700 ? 3 : 2);
  let density = sharpness();
  /** Where each message's dot is on the wall, and how big. */
  let bullets: { x: number; y: number }[] = [];
  /** Where each message comes on the wall, counted from the first line. */
  let turn: number[] = [];
  let bullet = 4;
  let card = { left: 0, right: 0, top: 0, bottom: 0 };
  let places: { x: number; y: number; size: number; yes: boolean }[] = [];
  let camera: (s: number) => Camera = () => ({ x: 0, y: 0, scale: 1 });
  let whole: Camera = { x: 0, y: 0, scale: 1 };
  /** The notes his other moments are on, how much each one stands out by now, and where its label goes, if there's room. */
  let cues: { step: Step; dot: number; much: number; at: [x: number, y: number] | null }[] = [];

  let progress = -1;
  let now = "lead" as Step;
  /** Seconds the web has been swaying, and since it came in. */
  let sways = 0;
  let opened = 0;
  /** The dot someone is pointing at, where the page was when they did, and the dot that's lit. */
  let hover = -1;
  let pointedAt = 0;
  let lit = -1;
  /** 1 while someone points at something and the rest is dim, and 1 while anything is lit at all. */
  let [dim, shine] = [0, 0];
  /** 1 once the rest of the web has stepped back behind the titles, and 1 while the dots with titles hold still. */
  let [calm, held] = [0, 0];
  /**
   * Whether the titles are up, whether the rest should be back behind them, and whether anyone has touched the web since it
   * landed. How long ago it landed and was touched, in seconds.
   */
  let [titled, quiet, stirred] = [false, false, false];
  let [landedFor, alone] = [0, 0];
  /** The camera while exploring, where it's going, and how much of it there is. */
  let free: { is: Camera; goal: Camera; much: number; on: boolean } | null = null;
  let awake = 3;
  let wired = { to: -1, much: 0 };
  let slow = 0;

  // Sizes

  /** Where something is in the pane, or in the dialog, once it has arrived, even if it's still on its way in. */
  const boxOf = (el: HTMLElement) => {
    let [left, top] = [0, 0];
    for (let at: Element | null = el; at instanceof HTMLElement && at !== pane && at !== dialog; at = at.offsetParent) {
      left += at.offsetLeft;
      top += at.offsetTop;
    }
    return { left, top, right: left + el.offsetWidth, bottom: top + el.offsetHeight };
  };
  /** Where some words are. They don't always fill their box. */
  const inkOf = (el: HTMLElement): Box => {
    const { left, top, bottom } = boxOf(el);
    const words = document.createRange();
    words.selectNodeContents(el);
    return [left, top, left + words.getBoundingClientRect().width, bottom];
  };

  function hang() {
    const items = messages.map((el) => el.parentElement!);
    const { size, turn: order } = fitWall(wall, items);
    const { left, top } = boxOf(wall);
    turn = order;
    bullet = Math.max(2.4, size * 0.15);
    bullets = items.map((item) => ({ x: left + item.offsetLeft + size * 0.3, y: top + item.offsetTop + size * 0.62 }));
  }

  function aim() {
    const upright = w / h < 0.9;
    const phone = Math.min(w, h) < 500;
    const bar = parseFloat(getComputedStyle(root).getPropertyValue("--bar"));
    const headOf = (name: Step) => boxOf(find(`[data-step="${name}"] h2`));
    /** Puts a place in the web somewhere on the screen. However little room there is, it never shrinks to nothing. */
    const put = (x: number, y: number, fits: number, left: number, top: number): Camera => {
      const scale = Math.max(fits, 0.03);
      return { x: x + (w / 2 - left) / scale, y: y + (H / 2 - top) / scale, scale };
    };
    // The homepage's picture is this same view, 1440 by 900, so the page picks up where the picture was.
    const cover = Math.max(w / 1440, H / 900);
    const lead = upright
      ? put(40, 60, Math.max(w / 900, h / 1950), w * 0.5, h * 0.43)
      : put(60, 20, 0.778 * cover, w * 0.5, H / 2 - 45 * cover);
    // Upright screens have the words below the web, and it gets all of the room above them. Big text can take all of that,
    // so then it goes behind the words.
    const under = bar + 34;
    const room = Math.max(Math.min(headOf("web").top, headOf("explore").top) - 10 - under, h * 0.3);
    const all = upright
      ? put(90, -20, Math.min((w * 1.625) / 2640, room / 1650), w * 0.5, under + room / 2)
      : put(120, 150, Math.min((w * 0.78) / 2640, h / 2150), w * 0.645, h * 0.5);
    // Phones get closer for the last step. All of the titles fit there, and it's clear which is whose.
    const tour = !phone
      ? all
      : upright
        ? put(138, -50, w * 0.00073, w * 0.5, under + room / 2)
        : put(260, -20, h * 0.00062, w * 0.645, h * 0.5 + 6);
    const closer = (by: number, { x, y, scale }: Camera): Camera => ({ x, y, scale: scale * by });
    // The five promises are all in one part of the web. They go between the words and the card.
    const beside = find('[data-step="promises"] .brain-words');
    const stacked = card.left < w * 0.25;
    const tight = h < 720;
    const wordsEnd = beside.offsetTop + beside.offsetHeight;
    const [top, bottom] = stacked
      ? [wordsEnd + (tight ? 22 : 34), card.top - (tight ? 32 : 46)]
      : [bar + (h < 500 ? 24 : 54), beside.offsetTop - 44];
    // The shortest phones have next to no room there. They still get to see that it's five of them.
    const tall = Math.max(84, bottom - top);
    // Big text can leave no room at all. They stay on the screen then, and once the card is over the words too, there's nothing
    // left to keep dark for them.
    const middle = clamp((top + bottom) / 2, bar + 20 + tall / 2, h - 20 - tall / 2);
    pane.style.setProperty("--words", `${stacked && card.top < wordsEnd ? middle - tall / 2 - 20 : wordsEnd}px`);
    const [left, right] = stacked ? [w * 0.12, w * 0.88] : [w * 0.12, card.left - Math.max(70, w * 0.09)];
    // They're close together, so the camera stops before they're all there is to see.
    const most = upright ? 3 * Math.min((w * 1.3) / 2640, (h * 0.6) / 2116) : 2.4 * all.scale;
    const five = put(-322, -4, Math.min(most, tall / 350, (right - left) / 310), (left + right) / 2, middle);
    whole = upright
      ? phone
        ? put(138, 20, w * 0.00073, w * 0.5, h * 0.5)
        : put(120, 150, (h * 0.86) / 2116, w * 0.5, h * 0.5)
      : phone
        ? put(200, 20, h * 0.0007, w * 0.5, h * 0.5)
        : put(120, 150, Math.min((w * 0.97) / 2640, (h - 60) / 2116), w * 0.5, h * 0.52);

    /** The view for a step that's about one note, and where that note's label goes. */
    const onNote = (name: Step, plain: Camera) => {
      const cue = cues.find((one) => one.step === name);
      if (!web || !cue) return plain;
      const { dot } = cue;
      const { title, links } = web.tell(dot);
      const label = { ...sizeOf(title, links), radius: noteSize() };
      const ends = web.beside[dot].map((other): [number, number] => [web!.x[other] - web!.x[dot], web!.y[other] - web!.y[dot]]);
      if (upright) {
        const [left, top, right, bottom] = [12, bar + 36, w - 12, headOf(name).top - 14];
        const found = closeUp(label, ends, { wide: right - left, tall: bottom - top }, all.scale * 1.5);
        if (found) {
          cue.at = [found.label[0], found.label[1]];
          return put(web.x[dot], web.y[dot], found.scale, (left + right) / 2 + found.note[0], (top + bottom) / 2 + found.note[1]);
        }
      }
      const { x, y, scale } = plain;
      const words = [...root.querySelectorAll<HTMLElement>(`[data-step="${name}"] :is(h2, .say), .brain-top .motion-toggle`)].map(inkOf);
      const found = makeRoom(
        label,
        ends.map(([x, y]) => [x * scale, y * scale]),
        // The web moves in a little and back out all the time.
        [1, 1 + BREATH].map((closer) => [w / 2 + (web!.x[dot] - x) * scale * closer, H / 2 + (web!.y[dot] - y) * scale * closer]),
        [12, bar, w - 12, h - 12],
        words,
        [w * 0.22, h * 0.22],
      );
      // Big text can leave no room for it anywhere. Then the note doesn't light up, so nothing gets in the way of the words.
      cue.at = found && [found.box[0], found.box[1]];
      return found ? { x: x - found.move[0] / scale, y: y - found.move[1] / scale, scale } : plain;
    };
    const asked = onNote("question", closer(1.05, all));
    const back = onNote("wrong", closer(0.84, all));
    // His note from August has long links up and down. On wide screens they go beside the words.
    const long = Math.min(all.scale * 1.25, (h - bar * 0.6 - 24) / 1410);
    const august = onNote("tool", put(174, 6, long, w * (h < 500 ? 0.62 : 0.67), (bar * 0.6 + h) / 2 - 6));
    const keys: [number, Camera][] = [
      [scenes.dive.from, lead],
      [scenes.dive.to, closer(3.6, lead)],
      [scenes.hush.from, closer(3.6, lead)],
      [scenes.gather.from, closer(1.5, all)],
      [step("web").drawn, all],
      [step("web").leaves, all],
      [step("question").drawn, asked],
      [scenes.back.from, asked],
      [scenes.back.to, back],
      [scenes.dark.from, back],
      [step("tool").drawn, august],
      [step("tool").leaves, august],
      [step("promises").drawn - 0.05, five],
      [scenes.count.from, five],
      [scenes.count.to, all],
      [step("explore").drawn, tour],
    ];
    const [x, y, scale] = (["x", "y", "scale"] as const).map((key) =>
      curve(keys.map(([at, value]) => [at, key === "scale" ? Math.log(value.scale) : value[key]])),
    );
    camera = (s) => ({ x: x(s), y: y(s), scale: Math.exp(scale(s)) });
  }

  /** Room for every dot that gets counted, down each column and then on to the next. */
  function lineUp() {
    places = grids.flatMap((el) => {
      const { left, top, right, bottom } = boxOf(el);
      const [of, yes] = [Number(el.dataset.of), Number(el.dataset.yes)];
      const rows = 5;
      const pitch = Math.min((right - left) / (of / rows), (bottom - top) / rows);
      return Array.from({ length: of }, (_, i) => ({
        x: left + (Math.floor(i / rows) + 0.5) * pitch,
        y: top + ((i % rows) + 0.5) * pitch,
        size: pitch * 0.32,
        yes: i < yes,
      }));
    });
  }

  const shapeNow = () => [pane.clientWidth, pane.clientHeight, devicePixelRatio].join();
  function measure() {
    [w, h, H] = [pane.clientWidth, safe.clientHeight, pane.clientHeight];
    shape = shapeNow();
    card = boxOf(cards);
    hang();
    aim();
    if (free?.on) stay();
    lineUp();
    if (lit >= 0) tag = { wide: label.offsetWidth, tall: label.offsetHeight };
    for (const name of names) [name.wide, name.tall] = sizeOfName(name.el);
    views = {};
    awake = 3;
    redraw();
  }

  // The web

  /** It steps back further each time the words are about one note. */
  const stepsBack: [number, number][] = [
    [step("web").leaves, 1],
    [step("question").drawn, CUES.question!.rest],
    [scenes.back.from, CUES.question!.rest],
    [scenes.back.to, CUES.wrong!.rest],
    [scenes.dark.from, CUES.wrong!.rest],
    [scenes.dark.to, CUES.tool!.rest],
    [step("tool").leaves, CUES.tool!.rest],
  ];
  /** How bright its dots are at each place in the story, and how strong its links. */
  const bright = curve([
    [scenes.dive.from + 0.04, 1],
    [scenes.dive.to - 0.12, 0],
    [scenes.gather.from - 0.05, 0],
    [scenes.gather.from, 1],
    ...stepsBack,
    [scenes.read.from, DARK],
    [scenes.count.from, DARK],
    [scenes.count.from + 0.3, 0],
    [scenes.whole.from + 0.1, 0],
    [scenes.whole.to - 0.05, 1],
  ]);
  const strong = curve([
    [scenes.dive.from + 0.04, 1],
    [scenes.dive.to - 0.16, 0],
    [scenes.gather.from - 0.05, 0],
    [scenes.gather.from, 1],
    ...stepsBack,
    [scenes.read.from, 0.22],
    [scenes.count.from, 0.22],
    [scenes.count.from + 0.3, 0],
    [scenes.whole.from + 0.15, 0],
    [scenes.whole.to, 1],
  ]);

  /** What the web is about right now: the dot under the pointer, or the day the words are about. */
  function subject() {
    if (free?.on || POINTS.has(now)) {
      if (hover >= 0) return hover;
      const cue = !free?.on && cues.find((one) => one.step === now);
      return cue && cue.at && progress > step(now).at + 0.05 && progress < step(now).leaves + 0.05 ? cue.dot : -1;
    }
    return -1;
  }

  function draw(dt: number) {
    if (!web || !painter || !pull) return;
    const s = progress;
    let { x: cx, y: cy, scale } = camera(s);
    if (free) {
      const much = ease(free.much);
      [cx, cy] = [mix(cx, free.is.x, much), mix(cy, free.is.y, much)];
      scale = Math.exp(mix(Math.log(scale), Math.log(free.is.scale), much));
    }
    const intro = still ? 1 : clamp(opened / OPENS);
    // It holds still where there are titles to read.
    const breath = free ? 0 : BREATH * (1 - through(scenes.whole, s));
    const closer = 1 + (breath / 2) * (1 - Math.cos((sways * Math.PI) / 34)) + 0.1 * (1 - ease(intro));
    scale *= closer;
    const [midX, midY] = [w / 2, H / 2];

    const gather = s < scenes.dive.to ? 1 : through(scenes.gather, s);
    const [light, links] = [bright(s), strong(s)];
    const about = subject();
    const quick = still ? 1 : 1 - Math.exp(-dt / 0.09);
    if (about !== lit) {
      lit = about;
      tell();
    }
    /** Goes most of the way to where something should be, and keeps drawing until it's there. */
    const toward = (is: number, goal: number) => {
      if (Math.abs(goal - is) < 0.003) return goal;
      awake = 3;
      return is + (goal - is) * quick;
    };
    // Pointing at a promise lights nothing up, so nothing goes dim either.
    dim = toward(dim, Number(hover >= 0 && lit >= 0));
    shine = toward(shine, Number(lit >= 0));
    for (const cue of cues) cue.much = toward(cue.much, Number(lit === cue.dot && now === cue.step && !free));

    const { count, x: homeX, y: homeY, radius, color } = web;
    const [night, bone, signal] = [kit.NIGHT, kit.BONE, kit.SIGNAL];
    const { EACH } = kit;
    const { ends } = painter;
    // It starts out still, exactly like its picture on the homepage.
    const drift = Math.min(5, 3.4 / scale) * ease(ramp(sways, 0, 3)) * (still ? 0 : 1);
    // Phones open on part of the web, up close. The dots stay small there, or they'd hide the lines.
    const opening = Math.min(w, h) < 500 ? mix(0.6, 1, through(scenes.dive, s)) : 1;
    const size = dotSize(scale) * opening;
    const t = sways;
    // Titles are easier to read when they hold still.
    held = toward(held, Number(titled || !!free?.on));
    const back = mix(1, QUIET, ease(calm));
    // What's lit is as bright as ever, for as long as there's a web to see.
    const full = clamp(light * 8);

    for (let i = 0; i < count; i++) {
      const [hx, hy] = [homeX[i], homeY[i]];
      const named = held && topics.has(i) ? held : 0;
      const sway = drift * (1 - named);
      const dx = sway * (Math.sin(hx * 0.0021 + hy * 0.0013 + t * 0.35) + 0.5 * Math.sin(hy * 0.0047 - t * 0.27));
      const dy = sway * (Math.cos(hy * 0.0019 - hx * 0.0016 + t * 0.31) + 0.5 * Math.sin(hx * 0.0043 + t * 0.23));
      const px = (hx + dx + pull.x[i] - cx) * scale + midX;
      const py = (hy + dy + pull.y[i] - cy) * scale + midY;

      near[i] = toward(near[i], Number(neighbors.has(i)));
      focus[i] = toward(focus[i], Number(i === lit));

      let there = 1;
      if (gather < 1) {
        const lands = 0.44 + 0.4 * luck(i, 3);
        there = pop(ramp(gather, lands, lands + 0.16));
      } else if (intro < 1) {
        // From the middle out.
        const late = 0.55 * Math.min(1, Math.hypot(hx - cx, hy - cy) / 1100) + 0.12 * luck(i, 3);
        there = pop(ramp(intro, late, late + 0.33));
      }
      const plain = light * mix(back, 1, named);
      const b = mix(mix(plain, Math.min(plain, DIM), dim), full, near[i]);
      const at = i * EACH;
      dots[at] = px;
      dots[at + 1] = py;
      dots[at + 2] = Math.max(radius[i] * size * Math.max(0, there) * (1 + 0.3 * focus[i]), 3.2 * named);
      dots[at + 3] = there > 0 && light > 0 ? 1 : 0;
      for (let k = 0; k < 3; k++) dots[at + 4 + k] = mix(night[k], color[i][k], b);
      dots[at + 7] = 0;
      ends[i * 4 + 2] = clamp(there) ** 2;
      ends[i * 4 + 3] = focus[i];
    }

    const paint = (i: number, tint: Color, much: number, b = 1) => {
      const at = i * EACH + 4;
      for (let k = 0; k < 3; k++) dots[at + k] = mix(dots[at + k], mix(night[k], tint[k], b), much);
    };

    // The note the words are about.
    for (const { dot, much } of cues) {
      if (!much) continue;
      const at = dot * EACH;
      dots[at + 2] = mix(dots[at + 2], noteSize(), much);
      paint(dot, bone, much);
    }

    // Everything he said that it went through. The promises stay until they get their own light.
    const out = 1 - ramp(s, scenes.count.from, scenes.count.from + 0.2);
    const heard = 1 - ramp(s, scenes.lights.from + 0.05, scenes.lights.to);
    const kept = new Set(state.order.map((message) => days[message]));
    spoken.forEach((i, n) => {
      const from = mix(scenes.read.from, scenes.read.to - 0.08, n / (spoken.length - 1));
      const on = ramp(s, from, from + 0.08) * (kept.has(i) ? out : heard);
      if (on <= 0) return;
      dots[i * EACH + 2] = mix(dots[i * EACH + 2], Math.max(dots[i * EACH + 2], w < 700 ? 4.5 : 6), on);
      paint(i, bone, on, 1 - 0.75 * dim * (1 - near[i]));
    });

    // The five promises, one after another.
    const glows: number[][] = [];
    const up = state.answers.length;
    let current = -1;
    state.order.forEach((message, n) => {
      const i = days[message];
      const on = ramp(s, scenes.lights.from + n * 0.045, scenes.lights.from + n * 0.045 + 0.14) * out;
      if (on <= 0) return;
      const at = i * EACH;
      const answer = state.answers[n];
      const isUp = n === up;
      if (isUp) current = i;
      const beat = isUp && !still && !isPaused() ? 0.5 + 0.5 * Math.sin(t * 2.4) : 0.5;
      dots[at + 2] = mix(dots[at + 2], Math.max(dots[at + 2] * 1.25, w < 700 ? 6 : 8) * (isUp ? 1.18 : 0.92), on);
      dots[at + 3] = 1;
      if (answer === "no") {
        paint(i, bone, on, 0.55);
        dots[at + 7] = on;
      } else paint(i, answer === "yes" ? bone : signal, on);
      ends[i * 4 + 3] = Math.max(ends[i * 4 + 3], on * (isUp ? 0.5 : 0));
      if (!answer) {
        const reach = (w < 700 ? 58 : 92) * (isUp ? 1.12 + 0.1 * beat : 0.8);
        glows.push([dots[at], dots[at + 1], reach, on * (isUp ? 0.95 : 0.55), ...signal, 0]);
      }
    });

    // Some of them line up to be counted.
    if (s > scenes.count.from && s < scenes.whole.to) {
      counted.forEach((i, n) => {
        const place = places[n];
        const leaves = scenes.count.from + 0.04 + 0.26 * luck(n, 5);
        const returns = scenes.whole.from + 0.03 + 0.2 * luck(n, 6);
        const much = ease(ramp(s, leaves, leaves + 0.44)) * (1 - ease(ramp(s, returns, returns + 0.4)));
        if (much <= 0) return;
        const at = i * EACH;
        dots[at] = mix(dots[at], place.x, much);
        dots[at + 1] = mix(dots[at + 1], place.y, much) - Math.sin(much * Math.PI) * 26;
        dots[at + 2] = mix(dots[at + 2], place.size, much);
        dots[at + 3] = 1;
        paint(i, bone, ramp(much, 0.1, 0.8), place.yes ? 1 : 0.42);
        dots[at + 7] = place.yes ? 0 : ramp(much, 0.55, 0.9);
      });
    }

    // The messages. Each one's dot is there from the start, and flies to the note for its day.
    messages.forEach((_, n) => {
      const at = (count + n) * EACH;
      const [comes, leaves] = [arrives(n, s), scenes.fly.from + 0.24 * luck(n, 7)];
      const home = days[n] * EACH;
      const flown = ease(ramp(s, leaves, leaves + 0.54));
      const wrong = state.wrong.includes(n);
      const found = Math.max(Number(state.found.includes(n)), raised[n]);
      const hush = through(scenes.hush, s) * (1 - ramp(s, scenes.shrink.from, scenes.shrink.to - 0.1));
      const arc = Math.sin(flown * Math.PI) * (luck(n, 8) - 0.5) * h * 0.3;
      dots[at] = mix(bullets[n].x, dots[home], flown) + arc;
      dots[at + 1] = mix(bullets[n].y, dots[home + 1], flown) - Math.abs(arc) * 0.4;
      dots[at + 2] = mix(bullet, Math.max(bullet, dots[home + 2]), flown) * comes * (1 + 0.5 * Math.sin(Math.PI * ramp(s, scenes.shrink.from, scenes.fly.from + 0.1)));
      dots[at + 3] = comes * (1 - ramp(s, scenes.fly.to - 0.02, scenes.fly.to + 0.14)) * (s < scenes.gather.to ? 1 : 0);
      const b = mix(mix(wrong ? 0.4 : 0.72, 0.16, hush), 1, found);
      for (let k = 0; k < 3; k++)
        dots[at + 4 + k] = mix(mix(night[k], mix(bone[k], signal[k], found), b), mix(color[days[n]][k], signal[k], found), flown);
      dots[at + 7] = wrong ? 1 - flown : 0;
      ends[(count + n) * 4 + 2] = 0;
    });

    const inFront = new Set([...topics].filter((i) => held && !neighbors.has(i)));
    for (const i of neighbors) inFront.add(i);
    if (s > scenes.read.from && heard > 0) for (const i of spoken) inFront.add(i);
    if (glows.length || state.answers.length) for (const message of state.order) inFront.add(days[message]);
    painter.draw(dots, inFront, glows, {
      w,
      h: H,
      dpr: Math.min(density, Math.sqrt(9e6 / (w * H))),
      width: w < 700 ? 0.5 : 0.55,
      links: 0.2 * links * back,
      lit: shine > 0 || glows.length ? 0.6 : 0,
      // The lines of the note the words are about are plain white.
      white: mix(0.35, 1, Math.max(...cues.map(({ much }) => much))),
      quiet: mix(1, 0.22, dim),
      gather: s > scenes.gather.from && s < scenes.gather.to ? gather : 0,
    });
    canvas.dataset.drawn = "";
    placeLabels(dt);
    placeWire(current, dt);
  }

  // What it says beside the dots

  let neighbors = new Set<number>();
  let tag = { wide: 0, tall: 0 };
  /** Writes something in the label. Phones only have room for a date on a line of its own. */
  function write(el: Element, title: string, links: string) {
    [el.firstElementChild!.textContent, el.lastElementChild!.textContent] = [title.replace(/ from (?=[A-Z])/, " from\n"), links];
  }
  /** How big the label is with something else in it. Screen readers would read out the real one. */
  function sizeOf(title: string, links: string) {
    const copy = label.cloneNode(true) as HTMLElement;
    copy.removeAttribute("role");
    copy.ariaHidden = "true";
    write(copy, title, links);
    holder.append(copy);
    const size = { wide: copy.offsetWidth, tall: copy.offsetHeight };
    copy.remove();
    return size;
  }
  function tell() {
    label.toggleAttribute("data-on", lit >= 0);
    // The lit one itself goes in front of the ones it links to.
    neighbors = new Set(lit < 0 ? [] : [...web!.beside[lit], lit]);
    if (lit < 0) return;
    const { title, links } = web!.tell(lit);
    write(label, title, links);
    tag = { wide: label.offsetWidth, tall: label.offsetHeight };
  }
  /** How big the note the words are about is, and how big a dot in the web is when it's this close. */
  const noteSize = () => (Math.min(w, h) < 500 ? 6 : 8);
  const dotSize = (scale: number) => Math.min(1.5, 0.86 * Math.sqrt(scale)) * (w < 700 ? 1.12 : 1);

  let names: Name[] = [];
  const sizeOfName = (el: HTMLElement) => {
    const { width, height } = el.getBoundingClientRect();
    return [Math.ceil(width), Math.ceil(height)];
  };
  let topics = new Set<number>();
  /** The two views that hold still, the last step and looking around: what titles stay clear of there, and each one's place. */
  let views: { [view in "step" | "look"]?: { around: Box[]; seats: number[] } } = {};
  let taken: Box[] = [];
  const spotOf = (dot: number) => [0, 1, 2].map((k) => dots[dot * kit.EACH + k]) as Spot;
  const clear = (box: Box, give = 0) => {
    const edge = 8 - give;
    return box[0] > edge && box[1] > edge && box[2] < w - edge && box[3] < H - edge && !taken.some((other) => meet(box, other, 6 - give));
  };
  /** Gives the titles their places for the last step, or around the buttons while someone looks around. */
  function settleIn() {
    if (!web || !names.length) return;
    const view = free?.on ? "look" : "step";
    const { around, seats } = (views[view] ??= findPlaces(view));
    taken = around;
    names.forEach((name, i) => (name.seat = seats[i]));
  }
  /** Finds every title a place in a view that holds still. This takes a few milliseconds, and longer on a phone. */
  function findPlaces(view: "step" | "look") {
    const boxes = (from: ParentNode, selector: string) =>
      [...from.querySelectorAll<HTMLElement>(selector)].map((el): Box => {
        const { left, top, right, bottom } = boxOf(el);
        return [left, top, right, bottom];
      });
    if (view === "look") taken = boxes(dialog, "button:not([data-dot]), .brain-how");
    else {
      const [left, top, right, bottom] = inkOf(find('[data-step="explore"] h2'));
      taken = [
        [0, 0, w, parseFloat(getComputedStyle(root).getPropertyValue("--bar"))],
        [left, top - 6, right, bottom],
        ...boxes(root, '.brain-top .motion-toggle, .brain-hint, [data-step="explore"] .button'),
      ];
    }
    const { x, y, scale } = view === "look" ? whole : camera(timeline.moments[LAST].at);
    const spots = names.map(({ dot }): Spot => [
      (web!.x[dot] - x) * scale + w / 2,
      (web!.y[dot] - y) * scale + H / 2,
      Math.max(3.2, web!.radius[dot] * dotSize(scale)),
    ]);
    return { around: taken, seats: seat(names, spots, clear) };
  }
  function placeLabels(dt: number) {
    const before = holder.hasAttribute("data-names");
    let over: Box | null = null;
    const cue = cues.find((one) => one.dot === lit && one.step === now);
    if (cue?.at && !free) {
      const [x, y] = spotOf(lit);
      const [left, top] = [clamp(x + cue.at[0], 8, w - tag.wide - 8), clamp(y + cue.at[1], 8, h - tag.tall - 8)];
      label.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
    } else if (lit >= 0) {
      const [x, y, r] = spotOf(lit);
      const { wide, tall } = tag;
      const gap = r + 14;
      const right = x + gap + wide < w - 12;
      const beside = right || x - gap - wide > 12;
      const left = clamp(right ? x + gap : beside ? x - gap - wide : x - wide / 2, 12, Math.max(12, w - wide - 12));
      // Without room on either side it goes above, clear of the finger.
      const top = clamp(beside ? y - tall / 2 : y - gap - tall, 70, (free?.on ? H : h) - tall - 12);
      label.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
      over = [left, top, left + wide, top + tall];
    }
    const shown = !!free?.on || titled;
    holder.toggleAttribute("data-names", shown);
    // With the whole web up, titles need some dark ground.
    holder.toggleAttribute("data-bright", shown && !quiet);
    if (!shown) return;
    settleIn();
    const seen = names.filter(({ dot }) => {
      const [x, y] = spotOf(dot);
      return x > 0 && x < w && y > 0 && y < H;
    });
    const found = placeNames(seen, spotOf, clear);
    const go = still || !before ? 1 : 1 - Math.exp(-dt / 0.11);
    for (const name of names) {
      const [x, y, r] = spotOf(name.dot);
      const place = found.get(name) ?? sidesOf(name, [x, y, r])[Math.max(0, name.side)];
      // One that has to change places goes there smoothly.
      name.x += (place[0] - x - name.x) * go;
      name.y += (place[1] - y - name.y) * go;
      if (go < 1 && Math.abs(place[0] - x - name.x) + Math.abs(place[1] - y - name.y) > 0.3) awake = 3;
      const box: Box = [x + name.x, y + name.y, x + name.x + name.wide, y + name.y + name.tall];
      const away = name.dot !== lit && ((!!over && meet(box, over)) || (hover >= 0 && !neighbors.has(name.dot)));
      name.el.toggleAttribute("data-off", !found.has(name) || away);
      // The label says it too. The title stays under the pointer, so moving along it doesn't put it out.
      name.el.toggleAttribute("data-lit", name.dot === lit);
      name.el.style.transform = `translate(${box[0].toFixed(1)}px, ${box[1].toFixed(1)}px)`;
    }
  }

  /** The line from a promise's note to its card. */
  function placeWire(dot: number, dt: number) {
    if (dot !== wired.to) wired = { to: dot, much: 0 };
    if (dot < 0 || !root.hasAttribute("data-cards")) {
      wired.much = 0;
      wire.style.opacity = "0";
      return;
    }
    if (wired.much < 1) awake = 3;
    wired.much = still ? 1 : Math.min(1, wired.much + dt / 0.42);
    const [x, y, r] = spotOf(dot);
    const stacked = card.left < w * 0.25;
    const middle = clamp(y, card.top + 26, card.bottom - 26);
    const turn = mix(x, card.left, 0.62);
    wire.setAttribute(
      "d",
      stacked
        ? `M${x.toFixed(1)} ${(y + r + 5).toFixed(1)}V${card.top.toFixed(1)}`
        : `M${(x + r + 6).toFixed(1)} ${y.toFixed(1)}H${turn.toFixed(1)}${Math.abs(middle - y) > 1 ? `V${middle.toFixed(1)}` : ""}H${card.left.toFixed(1)}`,
    );
    wire.style.opacity = "1";
    wire.style.strokeDashoffset = String(1 - ease(wired.much));
  }

  // The messages

  const arrives = (n: number, s: number) => {
    const from = mix(scenes.messages.from, scenes.messages.to - 0.24, (turn[n] ?? n) / (messages.length - 1));
    return ease(ramp(s, from, from + 0.24));
  };
  let written = "";
  function placeMessages(s: number) {
    const shown = s > scenes.messages.from && s < scenes.shrink.to + 0.02;
    const key = shown ? `${s} ${state.found} ${state.wrong} ${w} ${h}` : "";
    if (key === written) return;
    written = key;
    if (!shown) return messages.forEach((el) => (el.style.opacity = "0"));
    const hush = through(scenes.hush, s);
    messages.forEach((el, n) => {
      const comes = arrives(n, s);
      const from = scenes.shrink.from + 0.1 * luck(n, 9);
      const goes = ease(ramp(s, from, from + 0.2));
      const quiet = state.found.includes(n) ? 1 : mix(mix(state.wrong.includes(n) ? 0.34 : 1, 0.1, hush), 1, raised[n]);
      el.toggleAttribute("data-told", raised[n] > 0);
      el.style.opacity = (comes * quiet * (1 - goes)).toFixed(3);
      el.style.transform = goes ? `scale(${mix(1, 0.1, goes).toFixed(3)})` : comes < 1 ? `translateY(${((1 - comes) * 16).toFixed(1)}px)` : "";
    });
  }

  /** Lights up the five while the words say how the visitor did, top to bottom. They stay lit until they fly to their notes. */
  function light(dt: number) {
    told = progress >= step("result").at ? told + dt : 0;
    [...promises]
      .sort((a, b) => turn[a] - turn[b])
      .forEach((message, n) => {
        const goal = Number(told > LANDS + n * APART);
        const far = goal - raised[message];
        if (!far) return;
        raised[message] = Math.abs(far) < 0.01 ? goal : goal - far * Math.exp(-dt / 0.07);
        written = "?";
        awake = 3;
      });
  }

  /** Once the whole web is in, the titles come up, and what has none steps back for as long as nobody touches the web. */
  function settle(dt: number) {
    const landed = now === "explore" && progress > scenes.whole.to - 0.02 && !free;
    if (landed) landedFor += dt;
    else [landedFor, stirred] = [0, false];
    // Nothing moves while the dots are being counted, so that's a good time to find the titles their places.
    if (landed || (now === "learned" && progress > step("learned").drawn)) settleIn();
    alone = hover >= 0 || press ? 0 : alone + dt;
    const was = titled;
    titled = landedFor > WAITS;
    quiet = titled && alone > (stirred ? RESTS : WAITS);
    if (was === titled && calm === Number(quiet)) return;
    calm += clamp(Number(quiet) - calm, -dt / 0.3, dt / 0.8);
    awake = 3;
  }
  /** Someone moves over the web, or taps it. Without motion it stays up for as long as the pointer is there. */
  function stir(on: boolean) {
    if (now !== "explore" || free || (still ? on === stirred : !on)) return;
    [alone, stirred] = [0, on];
    redraw();
  }

  // One frame

  function follow(s: number) {
    progress = s;
    const next = steps[stepAt(s)].name;
    if (next !== now || !pane.dataset.at) {
      now = next;
      point(focused());
      pane.dataset.at = now;
      const at = stepAt(s);
      for (const el of words) {
        const its = steps.findIndex(({ name }) => name === el.dataset.step);
        el.dataset.when = its < at ? "past" : its > at ? "next" : "now";
      }
    }
    const dealt = s > step("promises").drawn - 0.12 && s < scenes.count.from + 0.02;
    if (dealt !== root.hasAttribute("data-cards")) {
      root.toggleAttribute("data-cards", dealt);
      cards.setAttribute("aria-live", dealt ? "polite" : "off");
    }
    placeMessages(s);
  }

  /** Without motion, the page goes from one finished step straight to the next. */
  const finished = (s: number) => {
    const at = steps.findLastIndex((_, i) => !i || s >= (timeline.moments[i - 1].at + timeline.moments[i].at) / 2);
    return timeline.moments[at].at;
  };
  let asked = false;
  function redraw() {
    if (!still || asked) return;
    asked = true;
    queueMicrotask(() => {
      asked = false;
      if (signal.aborted) return;
      const scroll = window.scrollY / H;
      const s = free?.on ? timeline.moments[LAST].at : finished(touch.matches ? timeline.read(scroll) : scroll);
      for (const message of promises) raised[message] = Number(s >= step("result").at);
      written = "?";
      follow(s);
      if (free) Object.assign(free, { is: { ...free.goal }, much: Number(free.on) });
      if (free && !free.on) free = null;
      titled = now === "explore" && !free;
      stirred &&= titled;
      quiet = titled && hover < 0 && !stirred;
      calm = Number(quiet);
      pull?.jump();
      draw(1);
    });
  }

  /** Puts the page on its last step, right away. That's where it is before, during and after exploring. */
  function stay() {
    jump(timeline.where(LAST, touch.matches) * H);
  }
  /** Moves the camera while someone explores. Once it's there, there's nothing new to draw. */
  function roam(dt: number) {
    if (!free) return;
    const { is, goal, much } = free;
    free.much = clamp(much + (free.on ? dt : -dt) / 0.7);
    // How far it still has to go, in pixels.
    const far = Math.hypot(goal.x - is.x, goal.y - is.y) * goal.scale + Math.abs(Math.log(goal.scale / is.scale)) * w;
    if (far > 0.05) {
      const go = 1 - Math.exp(-dt / 0.075);
      is.x += (goal.x - is.x) * go;
      is.y += (goal.y - is.y) * go;
      is.scale *= (goal.scale / is.scale) ** go;
    } else Object.assign(is, goal);
    if (far || free.much !== much) awake = 3;
    if (!free.on && !free.much) free = null;
  }

  // Pointing, dragging and exploring

  const pointOf = (event: MouseEvent) => {
    const { left, top } = holder.getBoundingClientRect();
    return [event.clientX - left, event.clientY - top];
  };
  /**
   * The dot at a place on the screen, or -1, and how far the closest one is. A finger covers several, so it gets the one whose
   * middle is closest.
   */
  function dotAt(x: number, y: number, finger: boolean): [dot: number, far: number] {
    if (!web || !(free?.on || POINTS.has(now) || now === "promises")) return [-1, Infinity];
    let [best, least, reach] = [-1, Infinity, 0];
    const { EACH } = kit;
    const only = now === "promises" && !free?.on ? state.order.map((message) => days[message]) : null;
    for (let i = 0; i < web.count; i++) {
      if (only && !only.includes(i)) continue;
      const [middle, r] = [Math.hypot(dots[i * EACH] - x, dots[i * EACH + 1] - y), dots[i * EACH + 2]];
      const far = finger ? middle : middle - r;
      if (far < least) [best, least, reach] = [i, far, finger ? Math.max(TAP, r) : REACH];
    }
    return [least < reach ? best : -1, least];
  }

  function zoom(x: number, y: number, by: number) {
    if (!free) return;
    const { goal } = free;
    const next = clamp(goal.scale * by, whole.scale * 0.8, 5);
    // What's under the pointer stays there.
    const [dx, dy] = [x - w / 2, y - H / 2];
    goal.x += dx / goal.scale - dx / next;
    goal.y += dy / goal.scale - dy / next;
    goal.scale = next;
    keepIn();
  }
  function keepIn() {
    if (!free) return;
    free.goal.x = clamp(free.goal.x, -1150, 1400);
    free.goal.y = clamp(free.goal.y, -880, 1180);
    redraw();
  }

  type Press = { dot: number; drags: boolean; x: number; y: number; moved: boolean; offX: number; offY: number; cam: Camera; vx: number; vy: number };
  const fingers = new Map<number, { x: number; y: number }>();
  let press: Press | null = null;
  /** Where the mouse was last. */
  let rested = { x: -1, y: -1 };
  const scaleNow = () => (free ? Math.exp(mix(Math.log(camera(progress).scale), Math.log(free.is.scale), ease(free.much))) : camera(progress).scale);

  function listen() {
    const on = <E extends Event>(target: EventTarget, types: string, heard: (event: E) => void, passive = true) =>
      types.split(" ").forEach((type) => target.addEventListener(type, heard as EventListener, { signal, passive }));
    const control = (event: Event) => !!(event.target as Element).closest?.("button:not([data-dot]), a, .brain-card, .brain-bar");
    /** The dot whose title it's on, or the nearest one. */
    const dotUnder = (event: PointerEvent) => {
      const title = names.find(({ el }) => el === event.target);
      const [x, y] = pointOf(event);
      return title ? title.dot : control(event) ? -1 : dotAt(x, y, event.pointerType !== "mouse")[0];
    };
    const pressAt = (x: number, y: number, more: Partial<Press>): Press => ({
      dot: -1,
      drags: false,
      moved: false,
      offX: 0,
      offY: 0,
      cam: { ...(free?.goal ?? whole) },
      vx: 0,
      vy: 0,
      x,
      y,
      ...more,
    });

    for (const surface of [pane, dialog]) {
      on(surface, "pointerdown", (event: PointerEvent) => {
        if (event.button || control(event)) return;
        const [x, y] = pointOf(event);
        const mouse = event.pointerType === "mouse";
        fingers.set(event.pointerId, { x, y });
        if (fingers.size > 1) {
          pull?.drop();
          press = null;
          return;
        }
        const dot = dotUnder(event);
        // There's a dot under nearly every finger, so while exploring by touch only the lit one can be dragged. Anywhere else
        // moves the view.
        press = pressAt(x, y, { dot, drags: mouse || !free?.on || dot === hover });
        // Letting go of the mouse outside the window still counts.
        if (free?.on || mouse) surface.setPointerCapture(event.pointerId);
        if (mouse && dot >= 0) event.preventDefault();
      }, false);
      on(surface, "pointermove", (event: PointerEvent) => {
        const [x, y] = pointOf(event);
        const finger = fingers.get(event.pointerId);
        if (finger && fingers.size === 2 && free?.on) {
          const [other] = [...fingers].filter(([id]) => id !== event.pointerId).map(([, place]) => place);
          const [was, is] = [Math.hypot(finger.x - other.x, finger.y - other.y), Math.hypot(x - other.x, y - other.y)];
          free.goal.x -= (x - finger.x) / 2 / free.goal.scale;
          free.goal.y -= (y - finger.y) / 2 / free.goal.scale;
          if (was > 8) zoom((x + other.x) / 2, (y + other.y) / 2, is / was);
          Object.assign(finger, { x, y });
          return;
        }
        if (!press || !finger) {
          if (event.pointerType !== "mouse") return;
          // A hand resting on the mouse isn't doing anything.
          if (Math.hypot(x - rested.x, y - rested.y) > 1) stir(!control(event) && dotAt(x, y, false)[1] < NEARBY);
          rested = { x, y };
          return point(dotUnder(event));
        }
        const scale = scaleNow();
        if (!press.moved && Math.hypot(x - press.x, y - press.y) > (event.pointerType === "mouse" ? 2 : 7)) {
          press.moved = true;
          // Outside the explorer, a finger going up or down is scrolling.
          const scrolls = event.pointerType !== "mouse" && !free?.on && Math.abs(y - press.y) > Math.abs(x - press.x);
          if (press.dot >= 0 && press.drags && !scrolls && pull && now !== "promises") {
            pull.grab(press.dot);
            [press.offX, press.offY] = [pull.x[press.dot], pull.y[press.dot]];
            point(press.dot);
            pane.dataset.dragging = "";
          }
        }
        if (!press.moved) return;
        if (pull && pull.holding() >= 0) pull.move(press.offX + (x - press.x) / scale, press.offY + (y - press.y) / scale);
        else if (free?.on) {
          free.goal.x = press.cam.x - (x - press.x) / free.goal.scale;
          free.goal.y = press.cam.y - (y - press.y) / free.goal.scale;
          press.vx = mix(press.vx, x - finger.x, 0.5);
          press.vy = mix(press.vy, y - finger.y, 0.5);
          keepIn();
        }
        Object.assign(finger, { x, y });
        awake = 3;
        redraw();
      });
      on(surface, "pointerup pointercancel", (event: PointerEvent) => {
        fingers.delete(event.pointerId);
        delete pane.dataset.dragging;
        const was = press;
        // After a pinch, the finger that's left goes on moving the view.
        const [left] = fingers.values();
        press = left && free?.on ? pressAt(left.x, left.y, { moved: true }) : null;
        if (pull && pull.holding() >= 0) {
          pull.drop();
          if (event.pointerType !== "mouse") point(event.type === "pointerup" && was ? was.dot : -1);
          awake = 3;
          redraw();
          return;
        }
        if (!was || event.type === "pointercancel") return;
        if (!was.moved) {
          if (now === "promises" && !free?.on) return void (was.dot >= 0 && onPick(state.order.find((message) => days[message] === was.dot)!));
          if (event.pointerType === "mouse") return;
          if (!still) stir(true);
          point(was.dot === hover ? -1 : was.dot);
        } else if (free?.on) {
          // It keeps going for a moment, like a page does.
          free.goal.x -= (was.vx * 7) / free.goal.scale;
          free.goal.y -= (was.vy * 7) / free.goal.scale;
          keepIn();
        }
      });
      on(surface, "pointerleave", (event: PointerEvent) => {
        if (event.pointerType !== "mouse" || press) return;
        if (still) stir(false);
        point(-1);
      });
    }

    on(dialog, "wheel", (event: WheelEvent) => {
      event.preventDefault();
      const [x, y] = pointOf(event);
      const turned = event.deltaY * (event.deltaMode ? 16 : 1);
      zoom(x, y, Math.exp(-clamp(turned, -120, 120) * (event.ctrlKey ? 0.012 : 0.0018)));
    }, false);
    // Safari has its own events for a pinch on a trackpad.
    let pinched = 1;
    on(dialog, "gesturestart gesturechange", (event: MouseEvent & { scale: number }) => {
      event.preventDefault();
      if (fingers.size) return;
      const [x, y] = pointOf(event);
      if (event.type === "gesturechange") zoom(x, y, event.scale / pinched);
      pinched = event.scale;
    }, false);
    on(dialog, "keydown", (event: KeyboardEvent) => {
      if (!free || event.metaKey || event.ctrlKey || event.altKey) return;
      const ways: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const way = ways[event.key];
      if (way) {
        free.goal.x += (way[0] * w * 0.14) / free.goal.scale;
        free.goal.y += (way[1] * H * 0.14) / free.goal.scale;
        keepIn();
      } else if ("+=".includes(event.key)) zoom(w / 2, H / 2, 1.4);
      else if ("-_".includes(event.key)) zoom(w / 2, H / 2, 1 / 1.4);
      else if (!["PageDown", "PageUp", "Home", "End"].includes(event.key) && (event.key !== " " || (event.target as Element).closest("button"))) return;
      event.preventDefault();
    }, false);
    on(dialog, "close", () => {
      // Back after the words, so the Tab key gets to the button before the titles.
      pane.append(holder);
      stay();
      if (free) free.on = false;
      point(-1);
      redraw();
    });

    // The titles, for the keyboard.
    on(holder, "focusin", (event: FocusEvent) => {
      const name = names.find(({ el }) => el === event.target);
      if (!name || !(event.target as Element).matches(":focus-visible")) return;
      point(name.dot);
      if (!free?.on || !web || isReturning()) return;
      const [x, y] = spotOf(name.dot);
      if (x > w * 0.12 && x < w * 0.88 && y > H * 0.16 && y < H * 0.84) return;
      [free.goal.x, free.goal.y] = [web.x[name.dot], web.y[name.dot]];
      keepIn();
    });
    on(holder, "focusout", (event: FocusEvent) => {
      if (names.find(({ el }) => el === event.target)?.dot === hover) point(-1);
    });
    // Screen readers press a title without a pointer.
    on(holder, "click", (event: MouseEvent) => {
      const name = !event.detail && names.find(({ el }) => el === event.target);
      if (name) point(name.dot);
    });

    // Anything the keyboard can reach brings the page to it.
    on(root, "focusin", (event: FocusEvent) => {
      const at = (event.target as Element).closest<HTMLElement>("[data-for]")?.dataset.for as Step | undefined;
      // Right after Tab ends a scroll, the web hasn't caught up with the page.
      const there = at === now && (still || touch.matches || at === steps[stepAt(window.scrollY / H)].name);
      if (!at || there || dialog.open || isReturning()) return;
      const i = steps.findIndex(({ name }) => name === at);
      window.scrollTo({ top: timeline.where(i, touch.matches) * H, behavior: "instant" });
    });
    // Phones say this every time a toolbar slides, and nothing here changes with those.
    on(window, "resize", () => {
      if (shapeNow() === shape) return;
      density = sharpness();
      measure();
    });
    on(touch, "change", measure);
    if (still) on(window, "scroll", redraw);
    // The browser can take the web away and give it back later. Until then the picture of it stands in.
    on(canvas, "webglcontextlost", (event) => {
      event.preventDefault();
      paintWith(null);
    }, false);
    on(canvas, "webglcontextrestored", () => {
      paintWith(kit.createPainter(canvas, web!, messages.length));
      // The titles and the label had no size while they were hidden.
      measure();
    });
  }

  /** The dot whose title has the keyboard's focus, or -1. */
  const focused = () => names.find(({ el }) => el === document.activeElement && el.matches(":focus-visible"))?.dot ?? -1;
  function point(dot: number) {
    if (dot === hover) return;
    [hover, pointedAt] = [dot, progress];
    holder.toggleAttribute("data-over", dot >= 0);
    awake = 3;
    redraw();
  }

  /** Without anything to draw it with, a picture of the web takes its place. */
  function paintWith(next: Painter | null) {
    painter = next;
    root.toggleAttribute("data-flat", !painter);
    if (!painter) delete canvas.dataset.drawn;
    awake = 3;
    redraw();
  }

  /** Weak graphics chips get fewer pixels before they get dropped frames. */
  function keepUp(dt: number) {
    slow = dt > 0.024 ? slow + 1 : Math.max(0, slow - 0.25);
    if (slow <= 24 || density <= 1) return;
    density = Math.max(1, density * 0.8);
    slow = 0;
  }

  const sizes = new ResizeObserver(measure);
  sizes.observe(pane);
  sizes.observe(cards);
  sizes.observe(find(".brain-heads"));
  sizes.observe(find('[data-step="promises"] .brain-words'));
  for (const el of [...grids, ...wall.children]) sizes.observe(el);
  document.fonts.ready.then(() => signal.aborted || measure());
  listen();

  const stop = still
    ? () => {}
    : onFrame((tick) => {
        const { dt, scroll, height } = tick;
        // While someone looks around the story stays on its last step, whatever happens to the page behind it.
        const goal = free?.on ? timeline.moments[LAST].at : touch.matches ? play(tick) : scroll / height;
        const was = progress;
        if (was < 0) measure();
        const next = was < 0 || Math.abs(goal - was) > 1.5 ? goal : goal + (was - goal) * Math.exp(-dt / 0.07);
        light(dt);
        follow(Math.abs(goal - next) < 1e-4 ? goal : next);
        settle(dt);
        // Scrolling lets go of whatever was lit.
        if (hover >= 0 && !free && !press && Math.abs(progress - pointedAt) > 0.03) point(focused());
        // Nothing to draw once it's off the screen.
        if (progress > pinned + 0.99 || !web) return;
        roam(dt);
        const moving = pull!.step(Math.min(dt, 0.05));
        opened += dt;
        const visible = bright(progress) > 0 || now === "promises";
        const swaying = visible && !isPaused();
        if (swaying) sways += dt;
        if (progress !== was || moving || swaying || opened < OPENS + 0.2) awake = 3;
        if (awake-- <= 0) return;
        keepUp(dt);
        draw(dt);
      });

  return {
    /** Brings in the web. `there` means a picture of it is already up. */
    load(file: WebFile, paint: Paint, there: boolean) {
      if (signal.aborted) return;
      kit = paint;
      web = readWeb(file);
      const total = web.count + messages.length;
      [dots, near, focus] = [new Float32Array(total * kit.EACH), new Float32Array(web.count), new Float32Array(web.count)];
      days = said.map(({ on }) => web!.on(on));
      const spokenOn = new Set(days);
      spoken = [...spokenOn];
      counted = Array.from({ length: web.count }, (_, i) => i)
        .filter((i) => !spokenOn.has(i))
        .sort((a, b) => luck(a, 4) - luck(b, 4))
        .slice(0, grids.reduce((sum, el) => sum + Number(el.dataset.of), 0));
      pull = createPull(web);
      cues = Object.entries(CUES).map(([name, { day }]) => ({ step: name as Step, dot: web!.on(day), much: 0, at: null }));
      if (progress >= 0) aim();
      opened = there ? OPENS : 0;
      paintWith(kit.createPainter(canvas, web, messages.length));
      return web.names;
    },
    /** The names of the dots that have one, once they're on the page. */
    name() {
      names = [...holder.querySelectorAll<HTMLElement>(".brain-names button")].map((el) => ({
        el,
        dot: Number(el.dataset.dot),
        seat: -1,
        side: -1,
        wide: sizeOfName(el)[0],
        tall: sizeOfName(el)[1],
        x: 0,
        y: 0,
      }));
      topics = new Set(names.map(({ dot }) => dot));
      views = {};
      awake = 3;
      redraw();
    },
    update(next: State) {
      state = next;
      written = "?";
      card = boxOf(cards);
      awake = 3;
      if (progress >= 0) placeMessages(progress);
      redraw();
    },
    explore() {
      if (!web) return;
      stay();
      const from = camera(progress);
      free = { is: { ...from }, goal: { ...whole }, much: 0, on: true };
      point(-1);
      slot.prepend(holder);
      dialog.showModal();
      redraw();
    },
    zoom: (by: number) => zoom(w / 2, H / 2, by),
    stop() {
      listening.abort();
      stop();
      sizes.disconnect();
      painter?.release();
      canvas.remove();
    },
  };
}
export type Scene = ReturnType<typeof createScene>;
