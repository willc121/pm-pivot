import type { CSSProperties } from "react";
import type { Timeline } from "./timeline";

type MarksProps = {
  timeline: Timeline;
  /** Which moments, counted from the top of the page. */
  first?: number;
  last?: number;
  /** Where in the story the marks are measured from. */
  since?: number;
  /** What links to some of the moments point to. */
  links?: Record<number, string>;
};
/** Where a swipe stops during a story. */
export function Marks({ timeline, first = 0, last = timeline.moments.length - 1, since = 0, links = {} }: MarksProps) {
  const { moments, find, where } = timeline;
  return moments.slice(first, last + 1).map(({ at }, i) => {
    const id = links[first + i];
    const style = { "--at": at - since, "--at-touch": where(first + i, true) - find(since) } as CSSProperties;
    return <span key={at} id={id} tabIndex={id ? -1 : undefined} className="mark" style={style} />;
  });
}

/**
 * Where a swipe stops in a part after the story: at its start, and at its end if it's taller than the screen. On a page
 * without a story these do nothing.
 */
export function PartMarks() {
  return (
    <>
      <span className="mark" data-part="start" />
      <span className="mark" data-part="end" />
    </>
  );
}
