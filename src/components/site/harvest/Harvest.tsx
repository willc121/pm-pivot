"use client";

import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { groups } from "@/content/readiness";
import Arrow from "../Arrow";
import { arrivedFrom, glide } from "../carry";
import { isStill } from "../frame";
import Ruler from "./Ruler";
import { FIRST, LAST, paces } from "./timeline";

type Props = {
  /** The name and the reason. */
  children: ReactNode;
  /** The data, one part after another. */
  parts: ReactNode;
  /** What's real about it, and what's pretend. */
  real: ReactNode;
  /** How many projects the homepage lists. It decides how big the name is. */
  count: number;
};

/**
 * One long shot. The visitor's message is saved and, years later, read. Then scrolling takes the wall it was saved in apart,
 * into one square for each website.
 */
export default function Harvest({ children, parts, real, count }: Props) {
  const root = useRef<HTMLElement>(null);

  // The name carries on from the homepage.
  useLayoutEffect(() => {
    const from = isStill() ? null : arrivedFrom("harvest");
    if (!from) return;
    // By the next frame the page is back at its top, and nothing has been painted yet.
    const frame = requestAnimationFrame(() => glide(root.current!.querySelector("h1")!, from.name));
    return () => cancelAnimationFrame(frame);
  }, []);

  // The encryption and the wall only load here, not when another page links to this one.
  useEffect(() => {
    let stop = () => {};
    let left = false;
    import("./demo").then(({ startDemo }) => {
      if (!left) stop = startDemo(root.current!);
    });
    return () => {
      left = true;
      stop();
    };
  }, []);

  const { wheel, touch } = paces;
  return (
    <section
      ref={root}
      className="harvest"
      data-scene="terrain"
      style={{ "--count": count, "--screens": wheel.screens, "--screens-touch": touch.screens } as CSSProperties}
    >
      {/* Where each picture stands finished. The first is where the data starts, and on phones a swipe stops at every one. */}
      {wheel.stops.map((at, i) => (
        <span
          key={at}
          id={i ? undefined : "data"}
          className="harvest-stop"
          tabIndex={i ? undefined : -1}
          style={{ "--at": at, "--at-touch": touch.stops[i] } as CSSProperties}
        />
      ))}
      <div className="harvest-canvas" aria-hidden="true" />

      <div className="harvest-pane">
        <div className="harvest-demo" data-at="typing" tabIndex={-1}>
          <div className="harvest-ground" />

          {/* This kind of form can't be sent anywhere, even before the script is ready. */}
          <form className="harvest-start" method="dialog" autoComplete="off">
            <label className="harvest-ask" htmlFor="harvest-message">
              Type a secret message.
            </label>
            <textarea
              id="harvest-message"
              rows={1}
              maxLength={600}
              spellCheck={false}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="sentences"
              enterKeyHint="send"
              data-gramm="false"
              aria-describedby="harvest-private"
            />
            <div className="harvest-intro">
              {children}
              <div className="harvest-go">
                <div className="harvest-buttons">
                  <button type="submit" className="button">
                    Send
                    <Arrow />
                  </button>
                  <a className="text-button" href="#data">
                    Skip to the data
                  </a>
                </div>
                <p id="harvest-private" className="caption" role="status">
                  Nothing you type leaves this page.
                </p>
              </div>
            </div>
          </form>

          <p className="harvest-tag harvest-yours" aria-hidden="true">
            Yours
          </p>
          <p className="sentence harvest-line" aria-hidden="true" />
          {["Sent with older encryption", "Sent with quantum-safe encryption"].map((label) => (
            <div key={label} className="harvest-note" aria-hidden="true">
              <p className="harvest-tag">{label}</p>
              <p className="harvest-fate" />
            </div>
          ))}

          <div className="harvest-wait" role="group" aria-label="Wait" inert>
            <p className="harvest-year" aria-hidden="true">
              {FIRST}
            </p>
            <div className="harvest-says">
              <p className="say" data-says="waiting">
                Imagine someone saved both copies. They can’t read them yet. They’re waiting for a new kind of computer, a
                quantum computer.
              </p>
              <p className="say" data-says="caught" data-off="">
                This time, quantum computers caught up in <b>2030</b>.{" "}
                <span data-off="">Nobody knows the real year. This one was random.</span>
              </p>
            </div>
            <div className="harvest-slider">
              <Ruler from={FIRST} to={LAST} years={[2026, 2030, 2035, 2040, 2045]} />
              <div className="harvest-thumb" aria-hidden="true">
                <p>
                  Drag the year
                  <Arrow />
                </p>
              </div>
              <input type="range" min={FIRST} max={LAST} step={1} defaultValue={FIRST} aria-label="Year" />
            </div>
            <div className="harvest-next" data-off="">
              <a className="button harvest-onward" href="#data">
                Who’s ready?
                <Arrow />
              </a>
              <button type="button" className="button harvest-again" data-outline="">
                Play again
              </button>
              <button type="button" className="text-button harvest-open">
                What’s real here
              </button>
            </div>
          </div>

          <p className="sr-only harvest-status" role="status" />
        </div>

        {parts}

        <div className="harvest-kinds" aria-hidden="true">
          <p className="key">
            <i />
            Ready
            <i data-hollow="" />
            Not ready
          </p>
          <ul>
            {groups.map(({ name, network, other }) => {
              const ready = network[0] + other[0];
              return (
                <li key={name}>
                  <b>{name}</b>
                  <span>
                    {ready} of {ready + network[1] + other[1]}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <dialog className="harvest-real" aria-labelledby="harvest-real" data-lenis-prevent>
        {real}
      </dialog>
    </section>
  );
}
