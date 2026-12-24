"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { isStill, onFrame } from "../frame";
import { clockAt, missionShown, stepAt } from "./journey";
import { patientWith, times, zulu } from "./mission";

/** Swaps the sentence, clock and patient line as the page scrolls. The sentences themselves are plain markup. */
export default function MissionText({ children }: { children: ReactNode }) {
  const pane = useRef<HTMLDivElement>(null);
  const clock = useRef<HTMLParagraphElement>(null);
  const holder = useRef<HTMLElement>(null);

  useEffect(() => {
    const steps = [...pane.current!.querySelectorAll<HTMLElement>("[data-step]")];
    let active = -2;
    const stop = onFrame(({ scroll, height }) => {
      if (isStill()) return;
      const s = scroll / height;
      const shown = s > missionShown[0] && s < missionShown[1];
      const step = shown ? Math.max(0, stepAt(s)) : s < missionShown[1] ? -1 : steps.length;
      if (step !== active) {
        active = step;
        pane.current!.dataset.shown = String(shown);
        steps.forEach((el, i) => (el.dataset.step = i < step ? "past" : i > step ? "next" : "now"));
      }
      const now = clockAt(s);
      const [time, name] = [zulu(now), patientWith(now)];
      if (clock.current!.textContent !== time) clock.current!.textContent = time;
      if (holder.current!.textContent !== name) {
        holder.current!.textContent = name;
        holder.current!.animate?.([{ opacity: 0 }, { opacity: 1 }], 350);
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
