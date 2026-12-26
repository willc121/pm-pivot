"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { promises, results, said } from "@/content/second-brain";
import { arrivedFrom, glide } from "../carry";
import { isStill, PINNED } from "../frame";
import MotionToggle from "../MotionToggle";
import { Marks } from "../scroll/Marks";
import { useStops } from "../scroll/useStops";
import Cards from "./Cards";
import { createScene, type Scene } from "./scene";
import { timeline } from "./timeline";

type Props = {
  /** The name and the reason. */
  children: ReactNode;
  /** How many projects the homepage lists. It decides how big the name is. */
  count: number;
};

const COUNT = ["none", "one", "two", "three", "four", "five"];

/** How they did. It never says which ones they missed. */
function outcome(found: number, played: boolean) {
  if (!played) return "None of those five promises were on my to-do list.";
  if (!found) return "You didn’t find any of the five. They weren’t on my to-do list either.";
  if (found === promises.length) return "You found all five. None of them were on my to-do list.";
  return `You found ${COUNT[found]}. None of the five were on my to-do list.`;
}
/** Never split between two lines. */
const TODOS = <span className="whitespace-nowrap">to-dos</span>;

/** Room for dots from the web to line up in, one for each thing it suggested. */
function Grid({ yes, of }: { yes: number; of: number }) {
  return <div className="brain-grid" data-of={of} data-yes={yes} style={{ "--of": of, "--yes": yes } as CSSProperties} />;
}

/** One web of notes behind everything. The camera moves through it, and the words, the messages and the cards come and go. */
export default function Brain({ children, count }: Props) {
  const root = useRef<HTMLElement>(null);
  const scene = useRef<Scene>(null);
  const [found, setFound] = useState<number[]>([]);
  const [wrong, setWrong] = useState<number[]>([]);
  const [note, setNote] = useState("");
  const [answers, setAnswers] = useState<("yes" | "no")[]>([]);
  /** Holds the order still once they've started going through them. */
  const [kept, setKept] = useState<number[] | null>(null);
  const [names, setNames] = useState<{ dot: number; name: string }[]>([]);
  useStops(timeline);

  const played = found.length + wrong.length > 0;
  // The ones they missed come first.
  const order = useMemo(
    () => kept ?? [...promises.filter((i) => !found.includes(i)), ...promises.filter((i) => found.includes(i))],
    [kept, found],
  );
  const added = answers.filter((answer) => answer === "yes").length;

  /** Brings one of the promises to the front, for someone who clicks its dot. */
  const pick = useRef<(message: number) => void>(() => {});
  useEffect(() => {
    pick.current = (message) => {
      const [done, left] = [order.slice(0, answers.length), order.slice(answers.length)];
      if (left.includes(message)) setKept([...done, message, ...left.filter((i) => i !== message)]);
    };
  }, [order, answers]);

  useLayoutEffect(() => {
    const el = root.current!;
    const made = createScene(el, (message) => pick.current(message));
    scene.current = made;
    const from = isStill() ? null : arrivedFrom("second-brain");
    // The homepage's picture is the same view, so it stays up until the live one is here. Phones crop it.
    const there = !!from?.visible && window.matchMedia(PINNED).matches;
    if (there) el.dataset.carried = "";
    // By the next frame the page is back at its top, and nothing has been painted yet.
    const frame = from ? requestAnimationFrame(() => glide(el.querySelector("h1")!, from.name)) : 0;
    // The words come first. The web is a separate download.
    Promise.all([import("@/content/web.json"), import("./paint")])
      .then(([{ default: file }, paint]) => {
        const named = made.load(file, paint, there);
        if (named) setNames(named);
      })
      .catch((error) => {
        console.error(error);
        // A picture of it stands in.
        el.dataset.flat = "";
      });
    return () => {
      cancelAnimationFrame(frame);
      made.stop();
      scene.current = null;
    };
  }, []);
  useEffect(() => scene.current?.update({ found, wrong, order, answers }), [found, wrong, order, answers]);
  useEffect(() => {
    if (names.length) scene.current?.name();
  }, [names]);

  const tap = (i: number) => {
    if (found.includes(i) || wrong.includes(i)) return;
    if (!said[i].promise) {
      setWrong([...wrong, i]);
      return setNote("Not that one.");
    }
    const all = found.length + 1 === promises.length;
    setFound([...found, i]);
    setNote(all ? "That’s all five." : `That’s ${COUNT[found.length + 1]}.`);
  };
  const answer = (said: "yes" | "no") => {
    setKept(order);
    setAnswers([...answers, said]);
  };
  const again = () => {
    setKept(null);
    setAnswers([]);
  };

  return (
    <section
      ref={root}
      className="brain"
      data-scene="terrain"
      style={{ "--screens": timeline.end.wheel, "--screens-touch": timeline.end.touch, "--count": count } as CSSProperties}
    >
      <Marks timeline={timeline} />
      <div className="brain-pane" data-at="lead" data-pane>
        <div className="brain-safe">
          <div className="brain-top">
            <MotionToggle />
            <p className="caption brain-hint" aria-hidden="true">
              <span>Point at a dot, or drag one.</span>
              <span>Tap a dot.</span>
            </p>
          </div>

          <div className="brain-step" data-step="lead" data-when="now">
            {children}
          </div>

          <div className="brain-said" data-for="wall">
            <div className="brain-heads">
              <div className="brain-words" data-step="wall" data-when="next">
                <h2 className="sentence">
                  Here are {said.length} things I said at work. Can you find the five promises?
                </h2>
                <div className="brain-tally">
                  <p className="brain-rings" aria-hidden="true">
                    {promises.map((i, n) => (
                      <i key={i} data-on={n < found.length || undefined} />
                    ))}
                  </p>
                  <div className="brain-tip">
                    <p className="say">Tap the ones you think are promises.</p>
                    <p className="say" role="status">
                      {note}
                    </p>
                  </div>
                </div>
              </div>
              <div className="brain-words" data-step="result" data-when="next">
                <h2 className="sentence">{outcome(found.length, played)}</h2>
              </div>
            </div>
            <ul className="brain-wall">
              {said.map(({ said: words }, i) => {
                const is = found.includes(i) ? "found" : wrong.includes(i) ? "wrong" : undefined;
                return (
                  <li key={i}>
                    <button type="button" data-message={i} data-is={is} onClick={() => tap(i)}>
                      {words}
                      {is && <span className="sr-only">{is === "found" ? " (a promise)" : " (not a promise)"}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="brain-step" data-step="web" data-when="next">
            <h2 className="sentence">
              The tool has gone through about 12,000 emails, chats and meetings so far, and made 1,094 notes.
            </h2>
          </div>

          <div className="brain-step" data-step="question" data-when="next">
            <h2 className="brain-big">“…but how does that actually help me?”</h2>
            <p className="say brain-under">I asked this the day after I linked all my notes together.</p>
          </div>

          <div className="brain-step" data-step="wrong" data-when="next">
            <div className="brain-words">
              <h2 className="sentence">
                Three weeks later, I asked the tool what to do next. It told me to wait for a reply, because it didn’t know
                I’d messaged that person again that afternoon.
              </h2>
              <p className="say">My notes were out of date, so I made it check my messages first.</p>
            </div>
          </div>

          <div className="brain-step brain-tool" data-step="tool" data-when="next">
            <h2 className="brain-big">In August I made a second tool.</h2>
            <p className="say brain-under">It reads my messages and finds {TODOS} I forgot to write down.</p>
          </div>

          <div className="brain-step brain-promises" data-step="promises" data-when="next">
            <div className="brain-words">
              <div>
                <h2 className="sentence">It found those five promises for me.</h2>
                <p className="say brain-rule">It doesn’t add anything to my list unless I say yes.</p>
              </div>
            </div>
          </div>
          <svg className="brain-wire" aria-hidden="true">
            <path pathLength="1" />
          </svg>
          <Cards order={order} answers={answers} found={played ? found : null} onAnswer={answer} onAgain={again} />

          <div className="brain-step brain-learned" data-step="learned" data-when="next">
            <div className="brain-grids">
              <figure>
                <figcaption>
                  When it was sure, I said yes {results.whenSure.yes} out of {results.whenSure.of} times.
                </figcaption>
                <Grid {...results.whenSure} />
              </figure>
              <figure>
                <figcaption>
                  When it wasn’t sure, I said yes {results.whenNotSure.yes} out of {results.whenNotSure.of} times.
                </figcaption>
                <Grid {...results.whenNotSure} />
              </figure>
            </div>
            <div className="brain-words">
              <h2 className="sentence">
                In seven weeks, it found {results.addedToList} {TODOS} that weren’t on my list. It also found{" "}
                {results.finishedButNotCheckedOff} I’d already done and could check off.
              </h2>
              <p className="say">Next, I want it to show me fewer {TODOS} it isn’t sure about.</p>
            </div>
          </div>

          <div className="brain-step" data-step="explore" data-when="next">
            <div className="brain-words" data-for="explore">
              <h2 className="sentence">
                These are my real notes. Most of them are private, so I can only show 14 of the titles.
              </h2>
              <div>
                <button type="button" className="button" onClick={() => scene.current?.explore()}>
                  Look around
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="brain-web">
          <div className="brain-shade" />
          <ul className="brain-names" data-for="explore" aria-label="Notes with titles I can show">
            {names.map(({ dot, name }) => (
              <li key={dot}>
                <button type="button" data-dot={dot}>
                  {name}
                </button>
              </li>
            ))}
          </ul>
          <p className="brain-label" role="status">
            <b />
            <span className="caption" />
          </p>
        </div>
      </div>

      <dialog className="brain-explore" aria-label="Look around" data-lenis-prevent="">
        <div className="brain-bar">
          <p className="caption brain-how" aria-hidden="true">
            <span>Scroll to zoom. Drag to move.</span>
            <span>Pinch to zoom. Drag to move.</span>
          </p>
          <form method="dialog">
            <button type="submit" className="button">
              Close
            </button>
          </form>
        </div>
        <div className="brain-slot" />
        <div className="brain-bar brain-zoom">
          <MotionToggle />
          <div>
            <button type="button" className="button" data-outline="" onClick={() => scene.current?.zoom(1 / 1.6)}>
              <span className="sr-only">Zoom out</span>
              <svg viewBox="0 0 14 14" aria-hidden="true">
                <path d="M2 7h10" />
              </svg>
            </button>
            <button type="button" className="button" data-outline="" onClick={() => scene.current?.zoom(1.6)}>
              <span className="sr-only">Zoom in</span>
              <svg viewBox="0 0 14 14" aria-hidden="true">
                <path d="M2 7h10M7 2v10" />
              </svg>
            </button>
          </div>
        </div>
      </dialog>
      <p className="sr-only" aria-live="polite">
        {answers.length > 0 && `To-dos on my list: ${added}.`}
      </p>
    </section>
  );
}
