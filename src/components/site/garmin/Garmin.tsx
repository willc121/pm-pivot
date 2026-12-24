"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { clamp, isStill, onFrame } from "../frame";
import Ask, { type Asked } from "./Ask";
import { dayOf, readActivities, yearsIn, yearsOf, type Fitness, type Focus, type History } from "./chart";
import { createChart, type Box, type View } from "./draw";
import Key from "./Key";
import Plot from "./Plot";
import { arrivedFrom } from "./shared";
import { drawnAt, fitnessAt, pinned, sceneAt, stepAt, steps as order, type Step } from "./timeline";

type Question = { question: string; tool: string; answer: string };
type Props = {
  /** The name and the reason. */
  children: ReactNode;
  history: History;
  fitness: Fitness;
  captions: { activities: string; fitness: string };
  /** The two questions Will asked, and what the first one is about. */
  questions: { activities: Question; fitness: Question };
  focus: Focus;
  /** How many projects the homepage lists. It decides how big the names are. */
  count: number;
};

const ease = (x: number) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
const between = (a: number, b: number, t: number) => a + (b - a) * t;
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
export default function Garmin({ children, history, fitness, captions, questions, focus, count }: Props) {
  const pane = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [asked, setAsked] = useState<Asked | null>(null);
  const activities = useMemo(() => readActivities(history), [history]);

  const named = useMemo(() => (asked ? yearsIn(asked.question, history) : []), [asked, history]);
  const total = (year: number) => activities.filter(({ day }) => day >= dayOf(year) && day < dayOf(year + 1)).length;
  const counted =
    named.length > 2
      ? `${named.reduce((sum, year) => sum + total(year), 0).toLocaleString("en-US")} activities in those years`
      : named.map((year, i) => `${total(year)}${i ? "" : " activities"} in ${year}`).join(", ");
  const inFocus = `${total(focus.year)} activities in ${focus.year}`;
  const activitiesNote = `${captions.activities}. The longer the line, the longer it took.`;
  const fitnessNote = `VO2 max, a measure of aerobic fitness. ${captions.fitness}`;
  const lit = useRef<number[]>([]);
  const redraw = useRef(() => {});
  useEffect(() => {
    lit.current = named;
    redraw.current();
  }, [named]);

  // Layout effect, so the first frame anyone sees already continues from the page they left.
  useLayoutEffect(() => {
    const [root, surface] = [pane.current!, canvas.current!];
    const chart = createChart(history, fitness, focus);
    const years = yearsOf(history);
    const steps = order.map(({ name }) => root.querySelector<HTMLElement>(`[data-step=${name}]`)!);
    const ask = steps.length - 1;
    const windows = steps.map((step) => step.querySelector<HTMLElement>(".activities-plot, .garmin-window")!);
    const across = window.matchMedia(ACROSS);
    const touch = window.matchMedia("(pointer: coarse)");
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
      const back = clamp(scene - 1);
      return {
        box,
        turned: !across.matches,
        zoom: scene <= 1 ? scene : 1 - back,
        lit: scene <= 1 ? 1 : between(1, 0.2, back),
        rest: scene <= 1 ? between(1, 0.3, scene) : between(0.3, 0.2, back),
        years: [],
        fitness: fitnessAt(s),
        drawn: drawnAt(s),
      };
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
      chart(g, view, fonts);
    };
    /** Around the lines: room for the dates and the numbers. */
    const around = (boxes: Box[], width: number): Box => {
      const top = Math.floor(Math.min(...boxes.map((b) => b.y))) - 36;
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
          const view = viewAt(order[i].rest, box);
          if (i === ask && lit.current.length)
            Object.assign(view, { fitness: 0, years: years.map((year) => Number(lit.current.includes(year))) });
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
      const before = arrivedFrom();
      if (!before) return;
      if (before.visible) carry = { from: boxOf(before.chart, root.getBoundingClientRect()), at: 0 };
      else surface.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450 });
      // Phones leave from further down the page, so the chart comes in past the key. The key waits for it.
      const legend = root.querySelector(".garmin-key")!;
      if (before.visible && before.chart.top < legend.getBoundingClientRect().top)
        legend.animate([{ opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }], { duration: 1000 });
      // The name glides from its place in the list.
      const name = root.querySelector("h1")!;
      if (before.name) {
        const [x, y] = [before.name.left - name.getBoundingClientRect().left, before.name.top - name.getBoundingClientRect().top];
        name.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: "none" }], {
          duration: 800,
          easing: "cubic-bezier(0.2, 0.7, 0.2, 1)",
        });
      }
    };

    const stop = onFrame(({ now, dt, scroll, height }) => {
      const goal = scroll / height;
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
      // Years only light up while the question box is there.
      const near = ease((progress - order[ask].at) / 0.3 + 0.4);
      let moving = false;
      glow.forEach((value, i) => {
        const target = lit.current.includes(years[i]) ? near : 0;
        if (Math.abs(target - value) > 0.002) moving = true;
        glow[i] = Math.abs(target - value) > 0.002 ? value + (target - value) * settle(0.2) : target;
      });
      const goalBox = boxes[ask];
      last ??= goalBox;
      if (Math.max(...(["y", "width", "height"] as const).map((side) => Math.abs(last![side] - goalBox[side]))) > 0.2) {
        last = move(last, goalBox, settle(0.16));
        moving = true;
      } else last = goalBox;
      follow();

      if (progress !== was || moving || carry) awake = 3;
      if (awake-- <= 0) return;

      const scene = sceneAt(progress);
      const from = Math.min(ask - 1, Math.floor(scene));
      let box = move(boxes[from], from + 1 === ask ? last : boxes[from + 1], scene - from);
      if (carry) {
        carry.at ||= now;
        const t = (now - carry.at) / 900;
        if (t < 1) box = move(carry.from, box, 1 - (1 - t) ** 3);
        else carry = null;
      }
      const view = viewAt(progress, box);
      view.years = glow;
      view.fitness *= 1 - Math.max(...glow);
      paint(surface, area!, view);
      root.dataset.live = "";
    });

    // The question box can be reached with the keyboard from anywhere. Bring the page to it.
    const reach = (event: FocusEvent) => {
      const inside = steps[ask].contains(event.target as HTMLElement);
      const height = root.parentElement!.offsetHeight / (pinned + 1);
      if (inside && stepAt(window.scrollY / height) !== ask) window.scrollTo({ top: order[ask].rest * height, behavior: "instant" });
    };
    root.addEventListener("focusin", reach);
    return () => {
      stop();
      sizes.disconnect();
      root.removeEventListener("focusin", reach);
      words.style.translate = "";
    };
  }, [history, fitness, focus]);

  return (
    <section className="garmin" data-scene="night" style={{ "--screens": pinned + 1, "--count": count } as CSSProperties}>
      <div
        ref={pane}
        className="garmin-pane"
        data-at="lead"
        data-shows={named.length ? "years" : "fitness"}
        data-long={named.length > 1 || undefined}
        data-pane
      >
        <canvas ref={canvas} className="garmin-canvas" aria-hidden="true" />
        {/* What the chart shows right now. Each step below says the same in its own words, for screen readers and the still version. */}
        <div className="garmin-key caption" aria-hidden="true">
          <Key />
          <ul>
            <li>
              <i style={{ background: "var(--signal)" }} />
              VO2 max, a measure of aerobic fitness
            </li>
          </ul>
          <p>{activitiesNote}</p>
          <p>{inFocus}</p>
          <p>{captions.fitness}</p>
          <p>{counted}</p>
        </div>

        <div className="garmin-step garmin-lead" data-step="lead" data-when="now">
          <Note colors>{activitiesNote}</Note>
          <Plot history={history} />
          {children}
        </div>

        <Answered step="activities" note={inFocus} colors {...questions.activities} />
        <Answered step="fitness" note={fitnessNote} {...questions.fitness} />

        <div className="garmin-step" data-step="ask" data-when="next">
          <Note colors={!!counted}>{counted || fitnessNote}</Note>
          <div className="garmin-window">
            <canvas aria-hidden="true" />
          </div>
          <Ask asked={asked} onAsk={setAsked} />
        </div>
      </div>
    </section>
  );
}

/** What a step's chart shows. */
function Note({ colors, children }: { colors?: boolean; children: string }) {
  return (
    <div className="garmin-note caption">
      {colors && <Key />}
      <p>{children}</p>
    </div>
  );
}

type AnsweredProps = Question & { step: Step; note: string; colors?: boolean };
function Answered({ step, note, colors, question, tool, answer }: AnsweredProps) {
  return (
    <div className="garmin-step" data-step={step} data-when="next">
      <Note colors={colors}>{note}</Note>
      <div className="garmin-window">
        <canvas aria-hidden="true" />
      </div>
      <div className="garmin-words">
        <h2 className="question">“{question}”</h2>
        <div className="answer">
          <p className="tool">{tool}</p>
          <p className="say">{answer}</p>
        </div>
      </div>
    </div>
  );
}
