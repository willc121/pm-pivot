import { useEffect, useRef } from "react";
import { promises, said } from "@/content/second-brain";

const COUNT = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"];
const inWords = (count: number) => (COUNT[count] ?? String(count)).toLowerCase();
const DAY = 24 * 60 * 60 * 1000;
/** How long after he said it his second tool found it, in words. */
function later(on: string, caught: string) {
  const days = Math.round((Date.parse(caught) - Date.parse(on)) / DAY);
  if (days < 2) return days ? "the next day" : "the same day";
  return days % 7 ? `${inWords(days)} days later` : `${inWords(days / 7)} ${days > 7 ? "weeks" : "week"} later`;
}

type Props = {
  order: number[];
  answers: ("yes" | "no")[];
  /** The ones the visitor found themselves, if they played. */
  found: number[] | null;
  onAnswer: (answer: "yes" | "no") => void;
  onAgain: () => void;
};
/** What his second tool shows him: one promise at a time, and he says what happens to it. */
export default function Cards({ order, answers, found, onAnswer, onAgain }: Props) {
  const again = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const up = order[answers.length];
  const done = up === undefined;
  const added = answers.filter((answer) => answer === "yes").length;
  const skipped = answers.length - added;
  const choice = !skipped
    ? "You said yes to all five."
    : skipped === order.length
      ? "You skipped all five."
      : `You said yes to ${inWords(order.length - skipped)} and skipped ${inWords(skipped)}.`;

  // The buttons change places at the end, so keyboard focus moves along.
  const was = useRef(done);
  useEffect(() => {
    if (was.current !== done) (done ? again : first).current?.focus({ preventScroll: true });
    was.current = done;
  }, [done]);

  return (
    // The scene turns this on once the cards are up. Before that, they'd give the answers away during the game.
    <div className="brain-card" data-for="promises" aria-live="off">
      {/* All of them share one place, so the card is always as tall as the tallest and the buttons never move. */}
      <div className="brain-card-all">
        {promises.map((i) => {
          const { said: words, on, in: where, promise } = said[i];
          const { means, caught } = promise!;
          return (
            <div key={i} className="brain-card-in" data-up={i === up || undefined}>
              <p className="caption brain-card-top">
                <span>{where === "call" ? "On a call" : "In a chat"}</span>
                {found && <span>{found.includes(i) ? "You picked this one" : "You didn’t pick this one"}</span>}
              </p>
              <blockquote className="brain-quote">“{words}”</blockquote>
              <p className="say brain-means">
                <i className="brain-box" aria-hidden="true" />
                <span>{means}</span>
              </p>
              <p className="caption">The tool found it {later(on, caught)}.</p>
            </div>
          );
        })}
        <div className="brain-card-in" data-up={done || undefined}>
          <p className="brain-quote">
            {added === order.length
              ? "All five to-dos are on my list."
              : added
                ? `${COUNT[added]} of the five to-dos ${added > 1 ? "are" : "is"} on my list.`
                : "Nothing went on my list."}
          </p>
          <p className="say">{choice}</p>
        </div>
      </div>
      <div className="brain-answers">
        {done ? (
          <button ref={again} type="button" className="button" data-outline="" onClick={onAgain}>
            Go through them again
          </button>
        ) : (
          <>
            <button ref={first} type="button" className="button" onClick={() => onAnswer("yes")}>
              Add to my list
            </button>
            <button type="button" className="button" data-outline="" onClick={() => onAnswer("no")}>
              Skip
            </button>
          </>
        )}
      </div>
    </div>
  );
}
