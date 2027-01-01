import { useEffect, useRef, type CSSProperties, type RefObject } from "react";
import { decision as words } from "@/content/medevac";
import { delayIds, sliders, type DelayId, type Delays } from "./days";
import { aloud, turns, turnsAloud, turnsAt, upTo } from "./dayWords";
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
/** How many letters the texts on them have at most. There's always room for that, so nothing depends on where the handles are. */
const letters = (texts: string[]) => Math.max(...texts.map(({ length }) => length));
const values = delayIds.flatMap((id) => Array.from({ length: sliders[id].most / sliders[id].step + 1 }, (_, i) => upTo(i * sliders[id].step)));
const room = { ...along("--turns", "repair", turnsAt), "--value": letters(values), "--mark": letters(Object.values(mark)) } as CSSProperties;

/** How long each delay can get. The line and the handle are drawn here, and the browser's own slider is for the keyboard and for screen readers. */
export default function Sliders({
  delays,
  past,
  about,
  moves,
  still,
}: {
  delays: Delays;
  /** Whether the first handle is past the mark. */
  past: boolean;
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
    <div ref={root} className="decide-sliders" role="group" aria-labelledby={about} style={room}>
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
              <p className="decide-mark" aria-hidden={!still || undefined}>
                {still ? turns : mark[past ? "past" : "before"]}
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
