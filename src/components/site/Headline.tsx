"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { clamp, isStill, onFrame } from "./frame";
import { headlineOut } from "./stage/journey";

/** Holds a page's opening words in place while the scene behind them starts to change, then lets them go. */
export default function Headline({ children, className }: { children: ReactNode; className: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    let last = -1;
    return onFrame(({ scroll, height }) => {
      const out = isStill() ? 0 : clamp((scroll / height - headlineOut[0]) / (headlineOut[1] - headlineOut[0]));
      if (out === last) return;
      last = out;
      el.style.opacity = String(1 - out);
      el.style.transform = out ? `translateY(${(-6 * out * out).toFixed(2)}svh)` : "";
      el.style.visibility = out === 1 ? "hidden" : "";
    });
  }, []);
  return (
    <div ref={ref} className={className} data-pane>
      {children}
    </div>
  );
}
