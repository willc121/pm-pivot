import { useEffect, useRef, type CSSProperties, type RefObject } from "react";
import { decision as words } from "@/content/medevac";
import { delayIds, sliders, turnsAt, type DelayId, type Delays } from "./days";
import { aloud, turns, turnsAloud, upTo } from "./dayWords";
import { grab } from "./grab";

/** What someone can do with them. */
export type Moves = {
  /** Moves one of them this far, in minutes. */
  slide: (id: DelayId, minutes: number) => void;
  /** They let go of it. */
  drop: () => void;
};
const along = (name: string, id: DelayId, minutes: number) => ({ [name]: (minutes / sliders[id].most).toFixed(4) }) as CSSProperties;
const { mark } = words.days;
/** The mark on the first one, and how many letters it says at most. */
const marked = { ...along("--turns", "repair", turnsAt), "--letters": Math.max(mark.past.length, mark.before.length) } as CSSProperties;

/** How long each delay can get. The line and the handle are drawn here, and the browser's own slider is for the keyboard and for screen readers. */
export default function Sliders({
  delays,
  about,
  moves,
  still,
}: {
  delays: Delays;
  /** The id of the heading they belong to. */
  about: string;
  /** It's null without scripts, because then nobody can move them. */
  moves: RefObject<Moves> | null;
  /** Without motion the handles go straight to where they belong. Otherwise realDays.ts moves them. */
  still?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!moves) return;
    const undo = delayIds.map((id) =>
      grab(root.current!.querySelector(`[data-delay=${id}]`)!, {
        move: (part) => moves.current.slide(id, part * sliders[id].most),
        drop: () => moves.current.drop(),
      }),
    );
    return () => undo.forEach((stop) => stop());
  }, [moves]);

  return (
    <div ref={root} className="decide-sliders" role="group" aria-labelledby={about}>
      {delayIds.map((id) => (
        <div key={id} className="decide-slider" data-delay={id} style={still ? along("--at", id, delays[id]) : undefined}>
          <p className="decide-delay" aria-hidden={moves ? true : undefined}>
            {words.days.sliders[id]} <span>{upTo(delays[id])}</span>
          </p>
          {moves && (
            <input
              type="range"
              min={0}
              max={sliders[id].most}
              step={sliders[id].step}
              value={delays[id]}
              aria-label={words.days.sliders[id]}
              aria-valuetext={aloud(delays[id])}
              aria-describedby={id === "repair" ? `${about}-turns` : undefined}
              onChange={({ target }) => {
                moves.current.slide(id, Number(target.value));
                moves.current.drop();
              }}
            />
          )}
          <div className="decide-track">
            {id === "repair" && (
              <p className="decide-mark" style={marked} aria-hidden={!still || undefined}>
                {still ? turns : mark[delays[id] > turnsAt ? "past" : "before"]}
              </p>
            )}
            <i className="decide-handle" />
          </div>
          {id === "repair" && (
            <p id={`${about}-turns`} hidden>
              {turnsAloud}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}
