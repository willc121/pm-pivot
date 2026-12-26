"use client";

import { useLayoutEffect, useMemo, useRef, type CSSProperties } from "react";
import { leave } from "../carry";
import { dayOf, kinds, readActivities, spanOf, yearsOf, type History } from "./chart";

const HEIGHT = 1600;

/** Every activity as a line, oldest first. */
export default function Plot({ history }: { history: History }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    return () => leave("activities", el);
  }, []);

  const [days, years] = useMemo(() => {
    const [from, to] = spanOf(history);
    const out = yearsOf(history).map((year) => ({ year, day: dayOf(year) - from, paths: kinds.map(() => "") }));
    for (const { day, kind, length } of readActivities(history))
      out.findLast((year) => year.day <= day - from)!.paths[kind] += `M${day - from} 0V-${Math.round(length * HEIGHT)}`;
    return [to - from, out];
  }, [history]);

  return (
    <div ref={ref} className="activities-plot" aria-hidden="true">
      <svg viewBox={`0 ${-HEIGHT} ${days} ${HEIGHT}`} preserveAspectRatio="none">
        {years.map((year, i) => (
          <g key={year.year} style={{ "--i": i } as CSSProperties}>
            {year.paths.map((d, kind) => d && <path key={kind} d={d} stroke={kinds[kind].color} />)}
          </g>
        ))}
      </svg>
      {years.map((year) => (
        <span
          key={year.year}
          className="caption"
          data-short={`’${String(year.year).slice(2)}`}
          style={{ "--at": year.day / days } as CSSProperties}
        >
          {year.year}
        </span>
      ))}
    </div>
  );
}
