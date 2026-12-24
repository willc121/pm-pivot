"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { clamp, isStill, onFrame } from "./frame";

type FillProps = {
  /** Parts light up one after another. */
  parts: ReactNode[];
  className?: string;
  /** Screen heights from the top: where the block is when it starts, and where its end is when it finishes. */
  from?: number;
  to?: number;
};

/** Fills in part by part as it moves up the screen. Without scripts or motion it is simply complete. */
export function Fill({ parts, className = "", from = 0.8, to = 0.6 }: FillProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current!;
    return onFrame(() => {
      if (isStill()) return void el.style.removeProperty("--fill");
      const { top, height } = el.getBoundingClientRect();
      const screen = window.innerHeight;
      if (top > screen * 1.2 || top + height < -screen * 0.2) return;
      const [start, stop] = [screen * from, screen * to - height];
      el.style.setProperty("--fill", clamp((start - top) / (start - stop)).toFixed(4));
    });
  }, [from, to]);

  return (
    <div ref={ref} className={`fill ${className}`} style={{ "--parts": parts.length } as CSSProperties}>
      {parts.map((part, i) => (
        <span key={i} className="part" style={{ "--i": i } as CSSProperties}>
          {part}
        </span>
      ))}
    </div>
  );
}

export function FillText({ children, ...rest }: { children: string } & Omit<FillProps, "parts">) {
  return <Fill {...rest} parts={children.split(" ").map((word, i, all) => (i < all.length - 1 ? `${word} ` : word))} />;
}
