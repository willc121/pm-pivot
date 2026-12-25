"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { clamp, isStill, onFrame, TOUCH } from "./frame";
import { headlineOut, missionAt } from "./stage/journey";

type Props = {
  children: ReactNode;
  className: string;
  /** They're the start of the mission, and keep its pace. */
  mission?: boolean;
};

/** Holds a page's opening words in place while the scene behind them starts to change, then lets them go. */
export default function Headline({ children, className, mission }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const touch = window.matchMedia(TOUCH);
    let last = -1;
    return onFrame((tick) => {
      const at = mission ? missionAt(tick, touch.matches) : tick.scroll / tick.height;
      const out = isStill() ? 0 : clamp((at - headlineOut[0]) / (headlineOut[1] - headlineOut[0]));
      if (out === last) return;
      last = out;
      el.style.opacity = String(1 - out);
      el.style.transform = out ? `translateY(${(-6 * out * out).toFixed(2)}svh)` : "";
      el.style.visibility = out === 1 ? "hidden" : "";
    });
  }, [mission]);
  return (
    <div ref={ref} className={className} data-pane>
      {children}
    </div>
  );
}
