import type { CSSProperties } from "react";

/** A row of ticks, four to a year. `years` get their numbers written under them. */
export default function Ruler({ from, to, years }: { from: number; to: number; years: number[] }) {
  const at = (year: number) => ({ "--at": (year - from) / (to - from) }) as CSSProperties;
  return (
    <div className="ruler" aria-hidden="true">
      {Array.from({ length: (to - from) * 4 + 1 }, (_, i) => from + i / 4).map((year) => (
        <i key={year} data-at={year} data-year={Number.isInteger(year) ? "" : undefined} style={at(year)} />
      ))}
      {years.map((year) => (
        <span key={year} style={at(year)}>
          {year}
        </span>
      ))}
    </div>
  );
}
