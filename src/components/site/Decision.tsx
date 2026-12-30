"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { decision as words } from "@/content/medevac";
import Arrow from "./Arrow";
import { letGo, tabbedTo } from "./focus";
import { isStill, jump, onFrame, TOUCH } from "./frame";
import { zulu } from "./stage/mission";
import { arrives, asked, costs, ends, handoffs, holder, planIds, say, write, type PlanId } from "./stage/plans";
import { stage } from "./stage/shared";
import StillPlan from "./stage/StillPlan";

/** How far apart its two stops are, in screens. A finger drags the page along with it, so they're further apart there. */
const GAP = { wheel: 0.7, touch: 1.25 };
/** How many minutes go by in a second. Waiting for the plane takes the longest, and that's 7 seconds. */
const PACE = 240 / 7;
/** Once the patient is at the hospital, the trip home goes by this much faster. */
const HOME = 3;

const [changes, times] = words.hands;
const never = () => () => {};

/** Where the plane breaks down. A plan flies on the map when someone picks it, and the second stop shows what all three cost. */
export default function Decision() {
  const root = useRef<HTMLElement>(null);
  const pick = useRef<(id: PlanId) => void>(() => {});
  /** The plan on the map. */
  const [on, setOn] = useState<PlanId | null>(null);
  /** The ones they have watched. */
  const [flown, setFlown] = useState<PlanId[]>([]);
  /** Which stop it's at, 1 or 2. It's 0 without scripts or motion, where everything shows. */
  const [stop, setStop] = useState(0);
  /** Without motion the map is a picture, and it starts with the last plan. */
  const shown = on ?? (stop ? null : "halfway");
  /** Without scripts nobody can pick, so the choices are only words. */
  const Choice = useSyncExternalStore(never, () => "button" as const, () => "p" as const);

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
    const none = { top: 0, right: 0, floor: 0 };
    const map = { el, gap: GAP.wheel, rooms: [none, none] as [typeof none, typeof none], plan: null as PlanId | null, now: asked };
    stage.decision = map;

    const note = find("note");
    const site = document.querySelector(".wordmark");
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
      const roof = moves ? Math.max(bar, site?.getBoundingClientRect().bottom ?? 0) : note.offsetTop + note.offsetHeight;
      const fits =
        Math.min(top + first + drop, top + second) >= roof &&
        foot.offsetTop + foot.offsetHeight <= end + 1 &&
        [...pane.querySelectorAll("h2, .decide-pick, dl > div, dd, .decide-keys span, .decide-hands")].every(
          (column) => column.scrollWidth <= column.clientWidth + 1,
        );
      return { drop, first, second, fits };
    };
    const measure = () => {
      // The still version is as long as it needs to be.
      if (isStill()) return pane.removeAttribute("style");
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
      const { drop, first, second } = place();
      Object.entries({ drop, first, second }).forEach(([name, far]) => set(`--${name}`, `${far}px`));
      const right = (heading: HTMLElement) => heading.offsetLeft + heading.offsetWidth;
      const question = ask.querySelector("h2")!;
      map.gap = touch.matches ? GAP.touch : GAP.wheel;
      map.rooms = [
        { top: line.offsetTop + first + drop, right: right(question), floor: choices.offsetTop + drop },
        { top: line.offsetTop + second, right: right(tell), floor: choices.offsetTop },
      ];
    };
    // Measuring changes the sizes it watches, so it waits for the next frame.
    let stale = false;
    const observer = new ResizeObserver(() => (stale = true));
    for (const item of [pane, note, line, ask, choices, tell, foot]) observer.observe(item);
    measure();

    let at = 0;
    let moving = false;
    /** Whether they picked this one. Otherwise it only flies because they went on without picking. */
    let picked = false;
    let pace = PACE;
    const watched = new Set<PlanId>();
    const count = (id: PlanId, now?: number) => {
      const { hospital, busy } = costs(id, now);
      const numbers = el.querySelectorAll<HTMLElement>(`[data-plan=${id}] [data-count]`);
      [hospital, busy].forEach((minutes, i) => {
        const text = write(minutes);
        if (numbers[i].textContent !== text) numbers[i].textContent = text;
      });
    };
    const start = (id: PlanId | null, theirs: boolean) => {
      [map.plan, map.now, moving, picked, pace] = [id, asked, !!id, theirs, PACE];
      status.textContent = "";
      el.style.setProperty("--flown", "0");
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
      start(id, true);
    };

    const leave = onFrame(({ dt, height }) => {
      if (stale) {
        stale = false;
        measure();
      }
      if (isStill()) {
        // If the map stops working in the middle of a flight, the numbers and the line still get to the end.
        if (at) {
          finish();
          el.style.removeProperty("--flown");
          setStop((at = 0));
        }
        return;
      }
      const into = -el.getBoundingClientRect().top / height;
      const here = into > map.gap / 2 ? 2 : 1;
      if (here !== at) setStop((at = here));
      el.toggleAttribute("data-near", into > -0.35 && into < map.gap + 1);
      if (at === 2 && !map.plan && into > map.gap - 0.1) start("halfway", false);
      if (at === 1 && map.plan && !picked) start(null, false);

      const { plan } = map;
      if (plan && moving) {
        pace += (PACE * (map.now < arrives(plan) ? 1 : HOME) - pace) * (1 - Math.exp(-dt / 0.15));
        map.now = Math.min(ends(plan), map.now + pace * dt);
        if (!watched.has(plan)) count(plan, at === 1 ? map.now : undefined);
        if (map.now === ends(plan)) {
          finish();
          const { hospital, busy } = costs(plan);
          if (picked) status.textContent = `${words.plans[plan]}: ${say(hospital)} ${words.hospital}. ${words.busy} for ${say(busy)}.`;
        }
        el.style.setProperty("--flown", String((map.now - asked) / (ends(plan) - asked)));
      }
      const time = zulu(map.now);
      if (clock.textContent !== time) clock.textContent = time;
      const who = holder(plan, map.now);
      if (name.textContent !== who) {
        name.textContent = who;
        name.animate?.([{ opacity: 0 }, { opacity: 1 }], 350);
      }
    });

    /** Tab can get to a choice from outside, and then the browser scrolls to somewhere between the stops. */
    const follow = ({ target, relatedTarget }: FocusEvent) => {
      if (isStill() || !tabbedTo(target as Element)) return;
      const [first, second] = marks.map((mark) => mark.getBoundingClientRect().top);
      if (Math.abs(first) < 2 || Math.abs(second) < 2) return;
      const before = relatedTarget as Element | null;
      const away = !!before && !el.contains(before);
      const after = away && !!(el.compareDocumentPosition(before) & Node.DOCUMENT_POSITION_FOLLOWING);
      jump(window.scrollY + (after || (!away && -first > second) ? second : first));
    };
    el.addEventListener("focusin", follow);
    return () => {
      leave();
      observer.disconnect();
      el.removeEventListener("focusin", follow);
      stage.decision = null;
    };
  }, []);

  return (
    <section
      ref={root}
      id="decide"
      className="decide"
      data-scene="terrain"
      data-stop={stop}
      data-picked={on ?? undefined}
      tabIndex={-1}
      aria-labelledby="decide-ask"
      style={{ "--gap": GAP.wheel, "--gap-touch": GAP.touch } as CSSProperties}
    >
      <span className="mark" data-takes="1.5" />
      <span className="mark" data-takes="1" style={{ "--at": GAP.wheel, "--at-touch": GAP.touch } as CSSProperties} />
      <div className="decide-pane" data-scene="night" data-when="still">
        <p className="decide-note caption">Simulated exercise</p>
        <StillPlan plan={shown ?? "halfway"} />
        <p className="decide-line" aria-hidden="true">
          <span className="decide-clock">{zulu(asked)}</span>
          <span className="decide-holder">
            <i className="patient" />
            <span>Patient with</span> <strong className="decide-name">{holder(null, asked)}</strong>
          </span>
        </p>
        <div className="decide-ask">
          <h2 id="decide-ask">{words.ask}</h2>
          <p>{words.situation}</p>
        </div>
        <div className="decide-plans">
          {/* On phones each of these is said once, above all three. */}
          <p className="decide-keys" aria-hidden="true">
            <span>{words.hospital}</span>
            <span>{words.busy}</span>
            <span>{changes}</span>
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
                      [words.hospital, hospital] as const,
                      [words.busy, busy] as const,
                    ].map(([what, minutes]) => (
                      <div key={what}>
                        <dt>{what}</dt>
                        <dd>
                          <span className="sr-only">{say(minutes)}</span>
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
                  {id === "halfway" && <p className="decide-army">{words.army}</p>}
                </div>
              </div>
            );
          })}
        </div>
        <h2 className="decide-tell">{words.answer}</h2>
        <div className="decide-foot">
          <p>{words.print}</p>
        </div>
        <p className="sr-only" role="status" />
      </div>
    </section>
  );
}
