"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { arrivedFrom, glide } from "../carry";
import { isReturning } from "../focus";
import { isStill, onFrame, TOUCH } from "../frame";
import { Marks } from "../scroll/Marks";
import { createPlayer } from "../scroll/timeline";
import { useStops } from "../scroll/useStops";
import Ask, { type Asked } from "./Ask";
import { dayOf, readActivities, yearsIn, yearsOf, type Fitness, type History, type Story } from "./chart";
import { between, createChart, ramp, type Box, type View } from "./draw";
import Key, { FitnessKey, LoadKey } from "./Key";
import Plot from "./Plot";
import { layers, pinned, sceneAt, stepAt, steps as order, timeline, type Step } from "./timeline";

/** What Will asked, and what came back. With `strava`, both answers are shown side by side. */
type Answer = { question: string; mine: string; tool?: string; note?: string; strava?: string };
type Props = {
  /** The name and the reason. */
  children: ReactNode;
  history: History;
  fitness: Fitness;
  story: Story;
  captions: { activities: string; race: string; fitness: string; load: string };
  answers: Record<"years" | "boston" | "fitness" | "load", Answer>;
  /** How many projects the homepage lists. It decides how big the names are. */
  count: number;
};

/** Questions that get the VO2 max line, as long as they don't name a year. */
const ABOUT_FITNESS = /\b(fit(ter|test|ness)?|aerobic)\b|\bvo2/i;
const move = (a: Box, b: Box, t: number): Box => ({
  x: between(a.x, b.x, t),
  y: between(a.y, b.y, t),
  width: between(a.width, b.width, t),
  height: between(a.height, b.height, t),
});
/** Room beside the lines for the dates, on phones. */
const LABELS = 52;
/** Where time runs across the screen: wide windows, and phones on their side. Matches garmin.css. */
const ACROSS = "(min-width: 861px), (min-width: 600px) and (max-height: 500px)";

/** The homepage's chart, answering questions. Scroll moves it, and so does whatever the visitor asks. */
export default function Garmin({ children, history, fitness, story, captions, answers, count }: Props) {
  const pane = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [asked, setAsked] = useState<Asked | null>(null);
  const activities = useMemo(() => readActivities(history), [history]);
  useStops(timeline);

  const question = asked?.question ?? "";
  const named = useMemo(() => yearsIn(question, history), [question, history]);
  /** What the chart shows while a visitor's question is up. */
  const showing = named.length ? "years" : ABOUT_FITNESS.test(question) ? "fitness" : "everything";
  const total = (year: number) => activities.filter(({ day }) => day >= dayOf(year) && day < dayOf(year + 1)).length;
  const counted =
    named.length > 2
      ? `${named.reduce((sum, year) => sum + total(year), 0).toLocaleString("en-US")} activities in those years`
      : named.map((year, i) => `${total(year)}${i ? "" : " activities"} in ${year}`).join(", ");
  const longer = `${captions.activities}. The longer the line, the longer it took.`;
  const wanted = useRef({ years: named, fitness: false });
  const redraw = useRef(() => {});
  useEffect(() => {
    wanted.current = { years: named, fitness: showing === "fitness" };
    redraw.current();
  }, [named, showing]);

  // Layout effect, so the first frame anyone sees already continues from the page they left.
  useLayoutEffect(() => {
    const [root, surface] = [pane.current!, canvas.current!];
    const chart = createChart(history, fitness, story);
    const years = yearsOf(history);
    const steps = order.map(({ name }) => root.querySelector<HTMLElement>(`[data-step=${name}]`)!);
    const ask = steps.length - 1;
    const windows = steps.map((step) => step.querySelector<HTMLElement>(".activities-plot, .garmin-window")!);
    const across = window.matchMedia(ACROSS);
    const touch = window.matchMedia("(pointer: coarse)");
    const swiped = window.matchMedia(TOUCH);
    /** Where the story is. On a touch screen it plays at its own pace. */
    const play = createPlayer(timeline);
    const fonts = {
      sans: getComputedStyle(root).fontFamily,
      mono: getComputedStyle(root.querySelector(".caption")!).fontFamily,
    };

    /**
     * A chart window in the coordinates of `host`, without the column for the dates. Its corner lands on a whole device
     * pixel, the way browsers place an SVG, so the first frame matches the picture it replaces.
     */
    const boxOf = (r: DOMRect, host: DOMRect): Box => {
      const snap = (x: number) => Math.round(x * devicePixelRatio) / devicePixelRatio;
      const inset = across.matches ? 0 : LABELS;
      return { x: snap(r.left) - host.left + inset, y: snap(r.top) - host.top, width: r.width - inset, height: r.height };
    };
    /** What the chart looks like at a scroll position, before anything has been asked. */
    const viewAt = (s: number, box: Box): View => {
      const scene = sceneAt(s);
      const from = Math.min(ask - 1, Math.floor(scene));
      return {
        ...chart.lookAt(order[from].name, order[from + 1].name, scene - from),
        box,
        turned: !across.matches,
        years: [],
        stretches: layers.stretches(s),
        race: layers.race(s),
        fitness: layers.fitness(s),
        load: layers.load(s),
      };
    };
    /** Dims the lines behind an answer, except the years it's about. `glow` is how far along each of those is. */
    const answer = (view: View, glow: number[], line: View["fitness"]) => {
      const dim = Math.max(line.shown, ...glow);
      view.training = between(view.training, 0.2, dim);
      view.rest = between(view.rest, 0.2, dim);
      view.years = glow;
      if (line.shown > 0) view.fitness = line;
    };
    /** Sizes a canvas to `area` of its parent and paints into it, in the parent's coordinates. */
    const paint = (el: HTMLCanvasElement, area: Box, view: View) => {
      const g = el.getContext("2d");
      if (!g || area.width <= 0 || area.height <= 0) return;
      const density = Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(9e6 / (area.width * area.height)));
      const [width, height] = [Math.round(area.width * density), Math.round(area.height * density)];
      if (el.width !== width || el.height !== height) {
        [el.width, el.height] = [width, height];
        Object.assign(el.style, { top: `${area.y}px`, width: `${area.width}px`, height: `${area.height}px` });
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, width, height);
      g.setTransform(density, 0, 0, density, -area.x * density, -area.y * density);
      chart.draw(g, view, fonts);
    };
    /** Around the lines: room for the dates and the numbers. */
    const around = (boxes: Box[], width: number): Box => {
      const top = Math.floor(Math.min(...boxes.map((b) => b.y))) - 54;
      return { x: 0, y: top, width, height: Math.ceil(Math.max(...boxes.map((b) => b.y + b.height))) + 40 - top };
    };

    let resized = () => redraw.current();
    const sizes = new ResizeObserver(() => resized());
    windows.forEach((el) => sizes.observe(el));
    document.fonts.ready.then(() => redraw.current());

    if (isStill()) {
      // Every state stands on its own, already finished.
      redraw.current = () =>
        steps.forEach((step, i) => {
          const el = step.querySelector<HTMLCanvasElement>(".garmin-window canvas");
          if (!el) return;
          const host = windows[i].getBoundingClientRect();
          const box = boxOf(host, host);
          const view = viewAt(order[i].leaves, box);
          if (i === ask) {
            const { years: lit, fitness: line } = wanted.current;
            answer(view, years.map((year) => Number(lit.includes(year))), { shown: Number(line), drawn: 1 });
          }
          paint(el, around([box], root.getBoundingClientRect().right - host.left), view);
          step.dataset.drawn = "";
        });
      redraw.current();
      return () => sizes.disconnect();
    }

    let boxes: Box[] = [];
    let area: Box | null = null;
    let shape = "";
    let progress = -1;
    let step = -1;
    let awake = 3;
    /** The question box's own chart window. It eases to a new size when an answer needs more room. */
    let last: Box | null = null;
    let typing = false;
    const words = steps[ask].querySelector<HTMLElement>(".garmin-words")!;
    const glow = years.map(() => 0);
    const line = { shown: 0, drawn: 0 };
    let carry: { from: Box; at: number } | null = null;
    redraw.current = () => (awake = 3);

    /** Keeps the words on the edge of the chart while it makes room for them. */
    const follow = () => {
      const [now, goal] = [last ?? boxes[ask], boxes[ask]];
      words.style.translate = `0 ${(now.y + now.height - goal.y - goal.height).toFixed(1)}px`;
    };
    const measure = () => {
      const host = root.getBoundingClientRect();
      boxes = windows.map((el) => boxOf(el.getBoundingClientRect(), host));
      area = around(boxes, host.width);
      const key = [host.width, host.height, across.matches].join();
      // The chart is hidden while someone types on a touch screen, so it comes back already in place.
      const hidden = touch.matches && !!steps[ask].querySelector("[data-typing]");
      if (key !== shape || hidden !== typing) last = null;
      [shape, typing] = [key, hidden];
      follow();
      awake = 3;
    };
    resized = measure;

    const arrive = () => {
      const before = arrivedFrom("activities");
      if (!before) return;
      // On the shortest phones the homepage's chart runs across and this one runs down, so it can't turn into it.
      const carries = before.visible && (across.matches || before.picture.height > 130);
      if (carries) carry = { from: boxOf(before.picture, root.getBoundingClientRect()), at: 0 };
      else surface.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450 });
      // Phones leave from further down the page, so the chart comes in past the key. The key waits for it.
      const legend = root.querySelector(".garmin-key")!;
      if (carries && before.picture.top < legend.getBoundingClientRect().top)
        legend.animate([{ opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }], { duration: 1000 });
      glide(root.querySelector("h1")!, before.name);
    };

    const stop = onFrame((tick) => {
      const { now, dt, scroll, height } = tick;
      const goal = swiped.matches ? play(tick) : scroll / height;
      const was = progress;
      // Not before the first frame, because the page is still being scrolled to its top until then.
      if (was < 0) {
        measure();
        arrive();
      }
      progress = progress < 0 || Math.abs(goal - progress) > 1.5 ? goal : goal + (progress - goal) * Math.exp(-dt / 0.07);
      if (Math.abs(goal - progress) < 1e-4) progress = goal;

      const next = stepAt(progress);
      if (next !== step) {
        step = next;
        root.dataset.at = order[step].name;
        steps.forEach((el, i) => (el.dataset.when = i < step ? "past" : i > step ? "next" : "now"));
      }

      // Nothing to draw once the next section covers it.
      if (progress > pinned + 1) return;

      const settle = (rate: number) => 1 - Math.exp(-dt / rate);
      let moving = false;
      const toward = (value: number, target: number) => {
        if (Math.abs(target - value) <= 0.002) return target;
        moving = true;
        return value + (target - value) * settle(0.2);
      };
      // Answers only change the chart while the question box is there.
      const near = ramp(progress, order[ask].at - 0.12, order[ask].at + 0.18);
      glow.forEach((value, i) => (glow[i] = toward(value, wanted.current.years.includes(years[i]) ? near : 0)));
      line.shown = toward(line.shown, wanted.current.fitness ? near : 0);
      if (!line.shown) line.drawn = 0;
      else if (line.drawn < 1) {
        line.drawn = Math.min(1, line.drawn + dt / 1.2);
        moving = true;
      }
      const goalBox = boxes[ask];
      last ??= goalBox;
      if (Math.max(...(["y", "width", "height"] as const).map((side) => Math.abs(last![side] - goalBox[side]))) > 0.2) {
        last = move(last, goalBox, settle(0.16));
        moving = true;
      } else last = goalBox;
      follow();

      if (progress !== was || moving || carry) awake = 3;
      if (awake-- <= 0) return;

      const from = Math.min(ask - 1, Math.floor(sceneAt(progress)));
      const [before, after] = [order[from], order[from + 1]];
      const target = from + 1 === ask ? last : boxes[from + 1];
      // It makes room before longer words arrive, and only grows once they're gone.
      const smaller = target.height < boxes[from].height;
      const moved = smaller ? ramp(progress, before.leaves, after.at) : ramp(progress, after.at, after.settled);
      let box = move(boxes[from], target, moved);
      if (carry) {
        carry.at ||= now;
        const t = (now - carry.at) / 900;
        if (t < 1) box = move(carry.from, box, 1 - (1 - t) ** 3);
        else carry = null;
      }
      const view = viewAt(progress, box);
      answer(view, glow, { shown: line.shown, drawn: ramp(line.drawn, 0, 1) });
      paint(surface, area!, view);
      root.dataset.live = "";
    });

    // The question box can be reached with the keyboard from anywhere. Bring the page to it.
    const reach = (event: FocusEvent) => {
      const height = root.parentElement!.offsetHeight / timeline.end[swiped.matches ? "touch" : "wheel"];
      // Right after Tab ends a scroll, the chart hasn't caught up with the page.
      const there = step === ask && (swiped.matches || stepAt(window.scrollY / height) === ask);
      if (there || isReturning() || !steps[ask].contains(event.target as HTMLElement)) return;
      window.scrollTo({ top: timeline.where(ask, swiped.matches) * height, behavior: "instant" });
    };
    root.addEventListener("focusin", reach);
    return () => {
      stop();
      sizes.disconnect();
      root.removeEventListener("focusin", reach);
      words.style.translate = "";
    };
  }, [history, fitness, story]);

  return (
    <section
      className="garmin"
      data-scene="night"
      style={
        { "--screens": timeline.end.wheel, "--screens-touch": timeline.end.touch, "--count": count } as CSSProperties
      }
    >
      <Marks timeline={timeline} />
      <div
        ref={pane}
        className="garmin-pane"
        data-at="lead"
        data-shows={showing}
        data-long={named.length > 1 || undefined}
        data-pane
      >
        <canvas ref={canvas} className="garmin-canvas" aria-hidden="true" />
        {/*
          What the chart shows right now. `data-on` lists the steps each part belongs to. Every step below repeats its own,
          for screen readers and the still version.
        */}
        <div className="garmin-key caption" aria-hidden="true">
          <Key on={showing === "fitness" ? "lead years boston" : "lead years boston ask"} />
          <FitnessKey on={showing === "fitness" ? "fitness ask" : "fitness"} />
          <LoadKey on="load" usual={story.load.usual} />
          <p data-on="lead">{longer}</p>
          <p data-on={showing === "everything" ? "years ask" : "years"}>{captions.activities}</p>
          <p data-on="boston">{captions.race}</p>
          <p data-on={showing === "fitness" ? "fitness ask" : "fitness"}>{captions.fitness}</p>
          <p data-on="load">{captions.load}</p>
          <p data-on={showing === "years" ? "ask" : ""}>{counted}</p>
        </div>

        <div className="garmin-step garmin-lead" data-step="lead" data-when="now">
          <Note of={<Key />}>{longer}</Note>
          <Plot history={history} />
          {children}
        </div>

        <Answered step="years" {...answers.years}>
          <Note of={<Key />} drawn={story.stretches.map(({ name }) => name).join(", then ") + "."}>
            {captions.activities}
          </Note>
        </Answered>
        <Answered step="boston" {...answers.boston}>
          <Note of={<Key />} drawn={`${story.race.name}, ${story.race.time}. Garmin’s guess, ${story.race.guess.time}.`}>
            {captions.race}
          </Note>
        </Answered>
        <Answered step="fitness" {...answers.fitness}>
          <Note of={<FitnessKey />}>{captions.fitness}</Note>
        </Answered>
        <Answered step="load" {...answers.load}>
          <Note of={<LoadKey usual={story.load.usual} />} drawn={`The last week, ${story.load.weeks.at(-1)!.load}.`}>
            {captions.load}
          </Note>
        </Answered>

        <div className="garmin-step" data-step="ask" data-when="next">
          <Note of={showing === "fitness" ? <FitnessKey /> : <Key />}>
            {showing === "years" ? counted : captions[showing === "fitness" ? "fitness" : "activities"]}
          </Note>
          <div className="garmin-window">
            <canvas aria-hidden="true" />
          </div>
          <Ask asked={asked} onAsk={setAsked} />
        </div>
      </div>
    </section>
  );
}

type NoteProps = {
  of: ReactNode;
  children: string;
  /** What is written on the chart itself, for anyone who can't see it. */
  drawn?: string;
};
/** What a step's chart shows. */
function Note({ of, children, drawn }: NoteProps) {
  return (
    <div className="garmin-note caption">
      {of}
      <p>{children}</p>
      {drawn && <p className="sr-only">{drawn}</p>}
    </div>
  );
}

function Answered({ step, children, question, tool, mine, note, strava }: Answer & { step: Step; children: ReactNode }) {
  return (
    <div className="garmin-step" data-step={step} data-when="next">
      {children}
      <div className="garmin-window">
        <canvas aria-hidden="true" />
      </div>
      <div className="garmin-words" data-both={!!strava || undefined}>
        <h2 className="question">“{question}”</h2>
        {strava ? (
          <div className="both">
            <div>
              <h3 className="caption">Mine</h3>
              <p className="say">{mine}</p>
            </div>
            <div>
              <h3 className="caption">Strava’s</h3>
              <p className="say">{strava}</p>
            </div>
          </div>
        ) : (
          <div className="answer">
            <p className="tool">{tool}</p>
            <p className="say">{mine}</p>
            {note && <p className="aside caption">{note}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
