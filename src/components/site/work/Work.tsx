"use client";

import Link from "next/link";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { projects } from "@/content/projects";
import Arrow from "../Arrow";
import { tabbedTo } from "../focus";
import { isStill, jump, onFrame, opened, PINNED, steer, TOUCH } from "../frame";
import { list, listLength, projectAt, showing } from "../stage/journey";
import { stage } from "../stage/shared";
import Unbroken from "../Unbroken";
import { createResting } from "./resting";
import { createStops } from "./stops";

/** The same place in the list with a wheel and on a touch screen. */
const at = (place: (touch: boolean) => number) => ({ "--at": place(false), "--at-touch": place(true) }) as CSSProperties;

/**
 * Every project in one list. On wide screens the list pins and scroll, hover or focus picks one. Each push of the wheel, or
 * press of Page Down, moves one project, and then on to each part after the list.
 * On phones, and without motion, each project is simply its own block.
 */
export default function Work({ pictures }: { pictures: ReactNode[] }) {
  const pane = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = pane.current!;
    const items = [...el.querySelectorAll<HTMLElement>("[data-reveal]")];
    const wide = window.matchMedia(PINNED);
    const touch = window.matchMedia(TOUCH);
    let on = -1;
    let byScroll = -1;
    /** Picked by hand. Holds until scrolling moves on to another project. */
    let picked = -1;
    /** One screen, in pixels. */
    let tall = window.innerHeight;
    const parts = [...el.closest("main")!.querySelectorAll<HTMLElement>(":scope > .work ~ section")];
    /** Every place to stop after the list. */
    const places = () => {
      const screen = window.innerHeight;
      const end = document.documentElement.scrollHeight - screen;
      return parts.flatMap((part) => {
        const { top, height } = part.getBoundingClientRect();
        const at = top + window.scrollY;
        // With very large text one can be taller than the screen. It stops at both ends.
        const ends = height > screen * 1.05 ? [at, at + height - screen] : [at];
        return ends.map((at, i) => ({ part, bottom: i > 0, at: Math.min(end, at) }));
      });
    };
    const stops = createStops({
      count: items.length,
      height: () => tall,
      shown: () => (picked < 0 ? byScroll : picked),
      pick: (index) => (picked = index),
      after: () => places().map(({ at }) => at / tall),
    });
    const stopping = () => wide.matches && !touch.matches && !isStill();
    const resting = createResting(places);
    const resize = () => {
      const to = stopping() ? resting.moved() : undefined;
      if (to !== undefined) jump(to);
    };
    const letGo = steer({
      wheel: (delta, at, page) => (stopping() && stops.take(delta, at, page) ? 0 : delta),
      step: (way, page, held) => stopping() && stops.step(way, page, held),
      forget: stops.forget,
    });
    const pointer = { x: -1, y: -1, travel: 0, over: -1, since: 0 };
    opened.at = performance.now();

    const show = (index: number) => {
      if (index === on) return;
      on = index;
      items.forEach((item, i) => item.toggleAttribute("data-on", i === index));
    };

    const stop = onFrame(({ now, scroll, height }) => {
      if (stopping()) resting.follow(scroll);
      else resting.forget();
      if (isStill()) return;
      if (!wide.matches) {
        if (on !== -1) el.removeAttribute("data-ground");
        on = -1;
        stage.covered = false;
        for (const item of items) {
          if (item.hasAttribute("data-on")) continue;
          const { top, bottom } = item.getBoundingClientRect();
          if (top < height * 0.7 && bottom > 0) item.setAttribute("data-on", "");
        }
        return;
      }
      tall = height;
      const s = scroll / height;
      const shown = s >= list.shown;
      // Coming back to the list, or straight to it, finds it already in place.
      el.toggleAttribute("data-instant", now - opened.at < 400);
      el.toggleAttribute("data-shown", shown);
      const next = projectAt(s, items.length, touch.matches);
      if (next !== byScroll) {
        byScroll = next;
        if (!stops.moving()) picked = -1;
      }
      if (pointer.over >= 0 && now - pointer.since > 60) {
        picked = pointer.over;
        pointer.over = -1;
      }
      show(picked < 0 ? byScroll : picked);
      const covers = shown && projects[on].picture !== "terrain";
      el.toggleAttribute("data-ground", covers);
      stage.covered = covers;
    });

    const indexOf = (target: EventTarget | null) => {
      const name = (target as Element | null)?.closest?.(".name");
      return name ? items.findIndex((item) => item.contains(name)) : -1;
    };
    const hover = (event: PointerEvent) => {
      const [dx, dy] = pointer.x < 0 ? [0, 0] : [event.clientX - pointer.x, event.clientY - pointer.y];
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.travel += Math.hypot(dx, dy);
      const index = indexOf(event.target);
      // A hand resting on the wheel isn't choosing anything.
      if (event.pointerType === "touch" || pointer.travel < 24) return;
      // Neither is one crossing the names on its way to the link on the right.
      if (index !== pointer.over || dx > Math.abs(dy)) pointer.since = performance.now();
      pointer.over = index;
    };
    const rest = () => {
      pointer.travel = 0;
      pointer.over = -1;
    };
    const click = (event: MouseEvent) => {
      const index = indexOf(event.target);
      if (index >= 0) picked = index;
    };
    const focus = (event: FocusEvent) => {
      const target = event.target as HTMLElement;
      const index = items.findIndex((item) => item.contains(target));
      if (index < 0 || !wide.matches || isStill() || !tabbedTo(target)) return;
      // Bring the scroll position along, so arrow keys carry on from here.
      const height = el.closest<HTMLElement>(".work")!.offsetHeight / (listLength(items.length, touch.matches) + 1);
      window.scrollTo({ top: showing(index, touch.matches) * height, behavior: "instant" });
      picked = index;
    };
    el.addEventListener("pointermove", hover);
    el.addEventListener("wheel", rest, { passive: true });
    el.addEventListener("click", click);
    el.addEventListener("focusin", focus);
    window.addEventListener("resize", resize);
    return () => {
      stop();
      stops.leave();
      letGo();
      stage.covered = false;
      el.removeEventListener("pointermove", hover);
      el.removeEventListener("wheel", rest);
      el.removeEventListener("click", click);
      el.removeEventListener("focusin", focus);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <section
      className="work"
      data-scene="night"
      data-when="still flow"
      aria-labelledby="work-title"
      style={
        {
          "--length": listLength(projects.length),
          "--length-touch": listLength(projects.length, true),
          "--count": projects.length,
        } as CSSProperties
      }
    >
      <span id="work" className="anchor" tabIndex={-1} style={at(() => showing(0) - list.pin)} />
      {/* The header turns solid here, as the pinned list starts to move under it. */}
      <span
        className="anchor"
        data-scene="night"
        data-when="pinned"
        style={at((touch) => listLength(projects.length, touch))}
      />
      {/* Where a swipe stops on a wide touch screen. Phones stop at the projects themselves. */}
      {projects.map(({ name }, i) => (
        <span key={name} className="anchor work-stop" style={at((touch) => showing(i, touch) - list.pin)} />
      ))}
      <div ref={pane} className="work-pane" data-pane data-list>
        <div className="work-ground" />
        <h2 id="work-title" className="work-title">
          What I’ve built, and why
        </h2>
        <ul className="projects">
          {projects.map(({ name, year, why, since, link, note, picture }, i) => (
            <li key={name} data-reveal data-picture={picture} style={{ "--i": i } as CSSProperties}>
              {pictures[i]}
              <div className="project-text">
                <h3>
                  {link ? (
                    <Link className="name" href={link.href}>
                      <span>
                        <Unbroken>{name}</Unbroken>
                      </span>
                    </Link>
                  ) : (
                    // Focusable, so the keyboard can pick it too.
                    <span className="name" tabIndex={0}>
                      <span>
                        <Unbroken>{name}</Unbroken>
                      </span>
                    </span>
                  )}
                </h3>
                <div className="detail">
                  <p className="caption">{year}</p>
                  <p className="reason">
                    <Unbroken>{why}</Unbroken> {since}
                  </p>
                  {link && (
                    <Link className="button" href={link.href}>
                      {link.label}
                      <span className="sr-only">: {name}</span>
                      <Arrow />
                    </Link>
                  )}
                  {note && <p className="caption">{note}</p>}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
