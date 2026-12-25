"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { isStill, onFrame, TOUCH } from "../frame";
import { useStops } from "../scroll/useStops";
import { clockAt, missionAt, missionShown, missionTimeline, stepAt } from "./journey";
import { patientWith, times, zulu } from "./mission";

/** Swaps the sentence, clock and patient line as the page scrolls. The sentences themselves are plain markup. */
export default function MissionText({ children }: { children: ReactNode }) {
  const pane = useRef<HTMLDivElement>(null);
  const clock = useRef<HTMLParagraphElement>(null);
  const holder = useRef<HTMLElement>(null);
  useStops(missionTimeline);

  useEffect(() => {
    // Held here because the refs are already empty during the last frames before this page goes away.
    const [root, time, name] = [pane.current!, clock.current!, holder.current!];
    const steps = [...root.querySelectorAll<HTMLElement>("[data-step]")];
    const touch = window.matchMedia(TOUCH);
    let active = -2;
    const stop = onFrame((tick) => {
      if (isStill()) return;
      const s = missionAt(tick, touch.matches);
      const shown = s > missionShown[0] && s < missionShown[1];
      const step = shown ? Math.max(0, stepAt(s)) : s < missionShown[1] ? -1 : steps.length;
      if (step !== active) {
        active = step;
        root.dataset.shown = String(shown);
        steps.forEach((el, i) => (el.dataset.step = i < step ? "past" : i > step ? "next" : "now"));
      }
      const now = clockAt(s);
      if (time.textContent !== zulu(now)) time.textContent = zulu(now);
      if (name.textContent !== patientWith(now)) {
        name.textContent = patientWith(now);
        name.animate?.([{ opacity: 0 }, { opacity: 1 }], 350);
      }
    });
    return stop;
  }, []);

  return (
    <div ref={pane} className="mission-pane" data-shown="false">
      <p ref={clock} className="clock" aria-hidden="true">
        {zulu(times.request)}
      </p>
      {children}
      <p className="holder" aria-hidden="true">
        <i className="patient" />
        <span>Patient with</span> <strong ref={holder}>{patientWith(times.request)}</strong>
      </p>
    </div>
  );
}
