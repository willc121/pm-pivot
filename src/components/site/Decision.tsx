"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { weather } from "@/content/days";
import { decision as words } from "@/content/medevac";
import Arrow from "./Arrow";
import { letGo, tabbedTo } from "./focus";
import { clamp, isStill, jump, onFrame, TOUCH } from "./frame";
import { start as atStart, type Delays } from "./stage/days";
import { longestAnswer, numbersFor, print, saysFor, spoken, write1000 } from "./stage/dayWords";
import { inside, layDays } from "./stage/layDays";
import { zulu } from "./stage/mission";
import { arrives, asked, costs, ends, handoffs, holder, planIds, say, write, type PlanId } from "./stage/plans";
import { createDays, put, stepOf } from "./stage/realDays";
import Scale from "./stage/Scale";
import { stage } from "./stage/shared";
import StillDays from "./stage/StillDays";
import StillPlan from "./stage/StillPlan";
import Sliders, { type Moves } from "./stage/Sliders";

/** How far apart its stops are, in screens. A finger drags the page along with it, so they're further apart there. */
const GAP = { wheel: 0.7, touch: 1.25 };
/** How many minutes go by in a second. Waiting for the plane takes the longest, and that's 7 seconds. */
const PACE = 240 / 7;
/** Once the patient is at the hospital, the trip home goes by this much faster. */
const HOME = 3;

const [changes, times] = words.hands;
const legend = words.days.tally;
/** How many days there are. */
const total = weather.length;
const never = () => () => {};

/**
 * Where the plane breaks down. A plan flies on the map when someone picks it, and the second stop shows what all three cost. At the
 * third one they all fly on every real day, and the visitor sets how long everything that could go wrong can take.
 */
export default function Decision() {
  const root = useRef<HTMLElement>(null);
  const pick = useRef<(id: PlanId) => void>(() => {});
  const moves = useRef<Moves>({ slide: () => {}, drop: () => {} });
  /** The plan on the map. */
  const [on, setOn] = useState<PlanId | null>(null);
  /** The ones they have watched. */
  const [flown, setFlown] = useState<PlanId[]>([]);
  /** What the sliders at the third stop say. */
  const [delays, setDelays] = useState(atStart);
  /** What the heading and the mark say. While someone drags, that's ahead of the closest step. */
  const [says, setSays] = useState(() => saysFor(atStart));
  /** They have moved by themselves, or someone has moved one. Until then the heading asks. */
  const [settled, setSettled] = useState(false);
  /** Which stop it's at, 1 to 3. It's 0 without scripts or motion, where everything shows. */
  const [stop, setStop] = useState(0);
  /** Without motion the map is a picture, and it starts with the last plan. */
  const shown = on ?? (stop ? null : "halfway");
  /** Without scripts nobody can pick, so the choices are only words. */
  const Choice = useSyncExternalStore<"button" | "p">(never, () => "button", () => "p");

  useEffect(() => {
    const el = root.current!;
    const find = (name: string) => el.querySelector<HTMLElement>(`.decide-${name}`)!;
    const [pane, line, ask, choices, tell, foot, clock, name] = [
      "pane",
      "line",
      "ask",
      "plans",
      "tell",
      "foot",
      "clock",
      "name",
    ].map(find);
    const status = el.querySelector<HTMLElement>("[role=status]")!;
    const marks = [...el.querySelectorAll<HTMLElement>(".mark")];
    const touch = window.matchMedia(TOUCH);
    const map: NonNullable<typeof stage.decision> = { el, gap: GAP.wheel, rooms: [], plan: null, now: asked, crowd: null };
    stage.decision = map;

    const [note, keys, other, rest] = ["note", "keys", "else", "rest"].map(find);
    const all = planIds.map((id) => {
      const plan = el.querySelector<HTMLElement>(`.decide-plan[data-plan=${id}]`)!;
      return {
        id,
        plan,
        canvas: plan.querySelector<HTMLCanvasElement>(".decide-dots")!,
        block: plan.querySelector<HTMLCanvasElement>(".decide-block")!,
        numbers: [...plan.querySelectorAll<HTMLElement>("[data-count]")],
      };
    });
    const tally = [...el.querySelectorAll<HTMLElement>("[data-tally]")];
    /** Reads out the numbers of all three plans, or of some of them. */
    const read = (now: Delays, ids?: PlanId[]) => (status.textContent = spoken(now, ids));
    const days = createDays(all, other, {
      changed: setDelays,
      says: setSays,
      settled: () => setSettled(true),
      // What the heading says by then.
      read: () => (status.textContent = other.querySelector("h2[data-on]")!.textContent),
    });
    const site = document.querySelector(".wordmark");
    /** Only its words. The link has more room around it than that. */
    const named = () => (site ? inside(site).bottom : 0);
    let at = 0;
    /**
     * Where everything goes. Both stops share the same words box. What's under the choices only shows at the second one, so until
     * then the rest sits lower. It fits if both stops start under the header, and no word sticks out of its column.
     */
    const place = () => {
      const { paddingBottom } = getComputedStyle(pane);
      const end = pane.clientHeight - parseFloat(paddingBottom);
      const drop = end - choices.offsetTop - choices.offsetHeight;
      const head = Math.min(ask.offsetTop, tell.offsetTop);
      const [first, second] = [ask, tell].map((heading) => heading.offsetTop - head);
      // On a phone held upright the note sits on the first line and moves with it. Otherwise it stays under the header.
      const moves = getComputedStyle(note).position === "static";
      const top = (moves ? note : line).offsetTop;
      // The name of the site can get taller than the header.
      const bar = parseFloat(getComputedStyle(pane).getPropertyValue("--bar"));
      const header = named();
      const roof = moves ? Math.max(bar, header) : note.offsetTop + note.offsetHeight;
      const noted = moves || note.offsetTop >= header - 1;
      const fits =
        Math.min(top + first + drop, top + second) >= roof &&
        foot.offsetTop + foot.offsetHeight <= end + 1 &&
        [...pane.querySelectorAll(".decide-ask h2, .decide-tell, .decide-pick, dd, .decide-hands")].every(
          (column) => column.scrollWidth <= column.clientWidth + 1,
        ) &&
        // What the numbers mean at the third stop is in these columns, too, and it's wider.
        [...(getComputedStyle(keys).display === "none" ? choices : keys).querySelectorAll<HTMLElement>(".decide-then")].every(
          ({ offsetWidth, parentElement }) => !offsetWidth || offsetWidth <= parentElement!.clientWidth + 1,
        );
      return { drop, first, second, roof, noted, fits };
    };
    const measure = () => {
      delete pane.dataset.third;
      // The still version is as long as it needs to be.
      if (isStill()) {
        ["style", "data-less", "data-full"].forEach((name) => pane.removeAttribute(name));
        return;
      }
      const set = (name: string, value: number | string) => pane.style.setProperty(name, String(value));
      set("--grown", 1);
      set("--fit", 1);
      // One line of the note is always 1.5 times its size, so this is how much larger the browser has made it.
      const size = parseFloat(getComputedStyle(note).getPropertyValue("--size"));
      set("--grown", (note.getBoundingClientRect().height / (1.5 * size)).toFixed(2));
      // Larger text gets as large as there's room for.
      if (!place().fits) {
        let most = 0;
        for (let step = 0.5; step > 0.02; step /= 2) {
          set("--fit", most + step);
          if (place().fits) most += step;
        }
        set("--fit", most);
      }
      const { drop, first, second, roof, noted, fits } = place();
      pane.toggleAttribute("data-full", !fits || !noted);
      const holder = find("holder").offsetLeft;
      Object.entries({ drop, first, second, holder }).forEach(([name, far]) => set(`--${name}`, `${far}px`));
      const right = (heading: HTMLElement) => heading.offsetLeft + heading.offsetWidth;
      const question = ask.querySelector("h2")!;
      map.gap = touch.matches ? GAP.touch : GAP.wheel;
      map.rooms = [
        { top: line.offsetTop + first + drop, right: right(question), floor: choices.offsetTop + drop },
        { top: line.offsetTop + second, right: right(tell), floor: choices.offsetTop },
      ];
      // The third stop has sizes of its own.
      pane.dataset.third = "";
      map.rooms.push(layDays({ pane, note, line, choices, keys, other, rest, plans: all }, { roof, count: total, ...days }));
      if (at < 3) delete pane.dataset.third;
    };
    // Measuring changes the sizes it watches, so it waits for the next frame.
    let stale = false;
    const observer = new ResizeObserver(() => (stale = true));
    // The line with the clock gets wider while it counts, and that changes nothing.
    for (const item of [pane, note, ask, choices, tell, foot]) observer.observe(item);
    measure();

    let moving = false;
    /** What the sliders say in the still version. */
    let still = atStart;
    /** Whether they picked this one. Otherwise it only flies because they went on without picking. */
    let picked = false;
    let pace = PACE;
    const watched = new Set<PlanId>();
    const count = (id: PlanId, now?: number) => {
      const { hospital, busy } = costs(id, now);
      const numbers = el.querySelectorAll<HTMLElement>(`[data-plan=${id}] [data-count]`);
      [hospital, busy].forEach((minutes, i) => put(numbers[i], write(minutes)));
    };
    const lines = new Map<PlanId, string>();
    /**
     * How far along the plan on the map is, from 0 to 1, for the line over it. It's only set on the plans. On all of this, the browser
     * would redo every style in here for every frame.
     */
    const along = (part: number | null) => {
      for (const { id, plan } of all) {
        const value = part === null ? "" : id === map.plan ? part.toFixed(4) : "0";
        if (lines.get(id) !== value) plan.style.setProperty("--flown", value);
        lines.set(id, value);
      }
    };
    const start = (id: PlanId | null, theirs: boolean) => {
      [map.plan, map.now, moving, picked, pace] = [id, asked, !!id, theirs, PACE];
      status.textContent = "";
      along(0);
      setOn(id);
    };
    /** Its numbers go to where they end up, even if it hasn't landed. */
    const finish = () => {
      if (!map.plan || !moving) return;
      moving = false;
      count(map.plan);
      stale = true;
      if (!picked || watched.has(map.plan)) return;
      watched.add(map.plan);
      setFlown([...watched]);
    };
    pick.current = (id) => {
      setOn(id);
      if (isStill()) return;
      finish();
      if (at < 3) return start(id, true);
      [map.plan, map.now, picked] = [id, ends(id), true];
      watched.add(id);
      setFlown([...watched]);
      read(days.pick(id), [id]);
    };
    moves.current = {
      slide(id, minutes) {
        if (!isStill()) return days.slide(id, minutes);
        still = { ...still, [id]: stepOf(id, minutes) };
        setDelays(still);
        setSays(saysFor(still));
      },
      drop: days.drop,
    };

    const appear = (item: HTMLElement) => item.animate?.([{ opacity: 0 }, { opacity: 1 }], 350);
    /** From all of the days back to one, after its plan is over. */
    const single = () => {
      still = days.leave();
      status.textContent = "";
      map.crowd = null;
      if (map.plan) map.now = ends(map.plan);
      planIds.forEach((id) => count(id));
      along(null);
      ["data-landed", "data-late"].forEach((name) => el.removeAttribute(name));
    };

    const leave = onFrame(({ dt, height }) => {
      if (stale) {
        stale = false;
        measure();
      }
      if (isStill()) {
        // If the map stops working in the middle of a flight, the numbers and the line still get to the end.
        if (at) {
          if (at === 3) single();
          finish();
          along(null);
          setStop((at = 0));
        }
        return;
      }
      const into = -el.getBoundingClientRect().top / height;
      const here = clamp(Math.round(into / map.gap), 0, 2) + 1;
      if (here !== at) {
        const before = at;
        setStop((at = here));
        pane.toggleAttribute("data-third", at === 3);
        if (before === 3) single();
        if (at === 3) {
          finish();
          if (!map.plan) start("halfway", false);
          moving = false;
          days.arrive(map.plan!);
        }
      }
      el.toggleAttribute("data-near", into > -0.35 && into < 2 * map.gap + 1);
      if (at === 2 && !map.plan && into > map.gap - 0.1) start("halfway", false);
      if (at === 1 && map.plan && !picked) start(null, false);
      if (at === 3) {
        const { crowd, inTime, late, part } = days.draw(dt);
        map.crowd = crowd;
        [inTime, late].forEach((days, i) => put(tally[i], write1000(days)));
        along(part);
        el.toggleAttribute("data-landed", inTime + late > 0);
        el.toggleAttribute("data-late", late > 0);
      }

      const { plan } = map;
      if (plan && moving) {
        pace += (PACE * (map.now < arrives(plan) ? 1 : HOME) - pace) * (1 - Math.exp(-dt / 0.15));
        map.now = Math.min(ends(plan), map.now + pace * dt);
        if (!watched.has(plan)) count(plan, at === 1 ? map.now : undefined);
        if (map.now === ends(plan)) {
          finish();
          const { hospital, busy } = costs(plan);
          if (picked) status.textContent = `${words.plans[plan]}: ${say(hospital)} ${words.hospital}, ${say(busy)} ${words.without}.`;
        }
        along((map.now - asked) / (ends(plan) - asked));
      }
      // With all of the days it says how long it has been, like the piles do.
      const time = map.crowd ? write(map.crowd.now - asked + 1e-6) : zulu(map.now);
      if (clock.textContent !== time) {
        if (clock.textContent!.endsWith("Z") === !!map.crowd) appear(clock);
        put(clock, time);
      }
      const who = holder(plan, map.now);
      if (name.textContent !== who) {
        const [before, after] = words.patient;
        name.previousElementSibling!.textContent = plan && map.now >= arrives(plan) ? after : before;
        name.textContent = who;
        appear(name);
      }
    });

    /** Tab can get to a choice from outside, and then the browser scrolls to somewhere between the stops. */
    const follow = ({ target, relatedTarget }: FocusEvent) => {
      if (isStill() || !tabbedTo(target as Element)) return;
      const tops = marks.map((mark) => mark.getBoundingClientRect().top);
      const last = tops.length - 1;
      const sliders = other.contains(target as Element);
      // They're about to move one, so none of them should move by itself.
      if (sliders) days.skip();
      if (tops.some((top, i) => Math.abs(top) < 2 && (i === last || !sliders))) return;
      const before = relatedTarget as Element | null;
      const away = !!before && !el.contains(before);
      const after = away && !!(el.compareDocumentPosition(before) & Node.DOCUMENT_POSITION_FOLLOWING);
      const nearest = tops.reduce((best, top, i) => (Math.abs(top) < Math.abs(tops[best]) ? i : best), 0);
      jump(window.scrollY + tops[sliders || after ? last : away ? 0 : nearest]);
    };
    el.addEventListener("focusin", follow);
    return () => {
      leave();
      observer.disconnect();
      el.removeEventListener("focusin", follow);
      stage.decision = null;
    };
  }, []);

  /** At the third stop, the numbers are for every day. */
  const real = stop === 3;
  const said = settled || !stop ? says.answer : null;
  const numbers = useMemo(() => numbersFor(delays), [delays]);
  const sliders = (about: string, still?: boolean) => (
    <Sliders delays={delays} past={says.past} about={about} moves={Choice === "button" ? moves : null} still={still} />
  );

  return (
    <section
      ref={root}
      id="decide"
      className="decide"
      data-scene="terrain"
      data-stop={stop}
      data-picked={on ?? undefined}
      data-answered={settled || undefined}
      tabIndex={-1}
      aria-labelledby="decide-ask"
      style={{ "--gap": GAP.wheel, "--gap-touch": GAP.touch } as CSSProperties}
    >
      <span className="mark" data-takes="1.5" />
      {[1, 2].map((i) => (
        <span
          key={i}
          className="mark"
          data-takes="1"
          style={{ "--at": GAP.wheel * i, "--at-touch": GAP.touch * i } as CSSProperties}
        />
      ))}
      <div className="decide-pane" data-scene="night" data-when="still">
        <p className="decide-note caption">
          {words.note}
          <span className="decide-days">{words.days.note}</span>
        </p>
        <StillPlan plan={shown ?? "halfway"} />
        <p className="decide-line" aria-hidden="true">
          <span className="decide-after">{words.days.after[shown ?? "halfway"]}</span>
          <span className="decide-after" data-short>
            {words.days.shortly}
          </span>
          <span className="decide-clock">{zulu(asked)}</span>
          <span className="decide-holder">
            <i className="patient" />
            <span>{words.patient[0]}</span> <strong className="decide-name">{holder(null, asked)}</strong>
          </span>
          <span className="decide-tally">
            <span className="decide-each">
              <i className="patient" />
              {legend.each}
            </span>
            <span>
              <i className="patient" />
              <b data-tally>0</b> {legend.inTime}
            </span>
            <span>
              <i className="patient" data-late />
              <b data-tally>0</b> {legend.late}
            </span>
          </span>
        </p>
        <div className="decide-ask">
          <h2 id="decide-ask">{words.ask}</h2>
          <p>{words.situation}</p>
        </div>
        <div className="decide-plans">
          {/* On phones each of these is said once, above all three. */}
          <p className="decide-keys" aria-hidden="true">
            <span>
              <span className="decide-then">{words.hospital}</span>
              <span className="decide-days">{words.days.inTime}</span>
            </span>
            <span>
              <span className="decide-then">{words.without}</span>
              <span className="decide-days">{words.days.ready}</span>
            </span>
            <span>
              <span className="decide-then">{changes}</span>
            </span>
          </p>
          {planIds.map((id) => {
            const { hospital, busy } = costs(id);
            const told = stop !== 1 || flown.includes(id);
            return (
              <div key={id} className="decide-plan" data-plan={id} data-on={shown === id || undefined} data-told={told || undefined}>
                <Choice
                  className="decide-pick"
                  {...(Choice === "button" && {
                    type: "button",
                    "aria-pressed": shown === id,
                    onClick: () => pick.current(id),
                    onMouseDown: letGo,
                  })}
                >
                  {words.plans[id]}
                  <Arrow />
                </Choice>
                <div className="decide-costs" aria-hidden={told ? undefined : true}>
                  <dl>
                    {[
                      { what: words.hospital, minutes: hospital, then: words.days.inTime },
                      { what: words.without, minutes: busy, then: words.days.ready },
                    ].map(({ what, minutes, then }, i) => (
                      <div key={what}>
                        <dt>
                          <span className="decide-then" aria-hidden={real || undefined}>
                            {what}
                          </span>
                          <span className="decide-days" aria-hidden={!real || undefined}>
                            {then}
                          </span>
                        </dt>
                        <dd>
                          <span className="sr-only">{real ? numbers[id][i].says : say(minutes)}</span>
                          <span data-count aria-hidden="true">
                            {write(minutes)}
                          </span>
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <p className="decide-hands">
                    <span>{changes} </span>
                    {times[handoffs(id)]}
                    <span>.</span>
                  </p>
                  {id === "halfway" && <p className="decide-crews">{words.crews}</p>}
                </div>
                <div className="decide-pile" aria-hidden="true">
                  <canvas className="decide-dots" />
                  <canvas className="decide-block" />
                  <Scale plan={id} />
                </div>
              </div>
            );
          })}
        </div>
        <h2 className="decide-tell">{words.answer}</h2>
        <div className="decide-foot">
          <p>{words.print}</p>
        </div>
        <div className="decide-else">
          <div className="decide-heads">
            <h2 id="decide-else" data-on={!said || undefined}>
              {words.days.ask}
            </h2>
            <h2 data-on={!!said || undefined}>{says.answer}</h2>
            {/* It changes while someone moves a slider, so there's always room for the longest one. */}
            <p aria-hidden="true">{longestAnswer}</p>
          </div>
          {sliders("decide-else")}
        </div>
        <p className="decide-rest">
          <span className="decide-print">{print} </span>
          <span className="decide-noted" aria-hidden="true">
            {words.note}
            {words.days.note}.
          </span>
        </p>
        {!stop && (
          <StillDays delays={delays} answer={said} numbers={numbers}>
            {sliders("decide-real", true)}
          </StillDays>
        )}
        <p className="sr-only" role="status" />
      </div>
    </section>
  );
}
