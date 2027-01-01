"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { plain, sizesOf } from "@/content/about";
import { letGo } from "../focus";
import { clamp, isStill, onFrame } from "../frame";
import { lookup, tell, units, write, type Unit } from "./away";
import { widthOf } from "./digits";
import { arrive, load, near } from "./near";

/** How long the number takes to count up when you get there, and to change units after that. In seconds. */
const COUNT = 1.7;
const CHANGE = 0.5;
/** If the answer takes longer than this, it's MIT to Seattle instead. In milliseconds. */
const PATIENCE = 3000;

/** Kilometers from the visitor to Seattle, or null when nobody knows. */
async function ask(): Promise<number | null> {
  const late = new AbortController();
  const timer = window.setTimeout(() => late.abort(), PATIENCE);
  try {
    const answer = await fetch("/api/distance", { cache: "no-store", signal: late.signal });
    const { kilometers } = await answer.json();
    return answer.ok && Number.isFinite(kilometers) ? kilometers : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/** What it says under the number. Without `real`, its link goes nowhere and only takes up the same room. */
function Words({ say, real }: { say: string; real?: boolean }) {
  const [before, after] = say.split(lookup.words);
  return (
    // All of it is replaced at once. A browser that translates the page swaps the text for its own, and React can't take that out.
    <span key={say}>
      {before}
      {after && <a {...(real && { href: lookup.href, target: "_blank", rel: "noreferrer" })}>{lookup.words}</a>}
      {after}
    </span>
  );
}

/** How far the visitor is from him, in one giant number. Without scripts, it's how far MIT is from Seattle. */
export default function Distance() {
  const section = useRef<HTMLElement>(null);
  const [unit, setUnit] = useState<Unit>("miles");
  const [away, setAway] = useState<number | null>();
  /** Whether the number has come into view. It waits for that to count up, and only does it once. */
  const [here, setHere] = useState(false);
  const [shown, setShown] = useState(0);
  const last = useRef(0);
  const known = typeof away === "number";
  const { amount, words } = tell(away ?? null, unit);
  /** The longest number, and the longest words. */
  const smoots = tell(away ?? null, "smoots");
  const ready = away !== undefined && here;

  useEffect(() => {
    const el = section.current!;
    const leaving = new AbortController();
    const { signal } = leaving;
    let asked = 0;
    const find = async () => {
      const turn = ++asked;
      const answer = await ask();
      if (turn === asked && !signal.aborted) setAway(answer);
    };
    const watching = [
      near(el, { rootMargin: "60% 0px" }, () => {
        load(el);
        find();
      }),
      near(el.querySelector(".far-number")!, { threshold: 0.9 }, () => setHere(true)),
    ];
    // The Back button can bring back the page as it was, and they may be somewhere else by now.
    window.addEventListener("pageshow", ({ persisted }) => void (persisted && asked && find()), { signal });
    el.addEventListener("focusin", arrive, { signal });
    return () => {
      leaving.abort();
      watching.forEach((stop) => stop());
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const from = last.current;
    const lasts = isStill() ? 0 : from ? CHANGE : COUNT;
    let time = 0;
    const stop = onFrame(({ dt }) => {
      time += dt;
      const t = lasts ? clamp(time / lasts) : 1;
      last.current = from + (amount - from) * (1 - (1 - t) ** 4);
      setShown(last.current);
      if (t === 1) stop();
    });
    return stop;
  }, [ready, amount]);

  return (
    <section
      ref={section}
      id="distance"
      className="far"
      data-scene="photo"
      data-ready={ready ? "" : undefined}
      aria-labelledby="far-title"
    >
      <picture>
        <source
          media="(max-aspect-ratio: 4/5)"
          srcSet={sizesOf(plain.tall)}
          sizes={`max(100vw, ${Math.round(100 * plain.tall.ratio)}vh)`}
        />
        <img
          src={`/about/${plain.wide.file}-${plain.wide.widths[0]}.avif`}
          srcSet={sizesOf(plain.wide)}
          sizes={`max(100vw, ${Math.round(100 * plain.wide.ratio)}vh)`}
          alt={plain.alt}
          loading="lazy"
          decoding="async"
        />
      </picture>
      <div className="far-pane">
        <h2 id="far-title" className="sr-only">
          How far are you from me?
        </h2>
        {/* As big as the longest one can be, so it doesn't change size with the unit. Once it's translated, it couldn't change at all. */}
        <p className="far-number" aria-hidden="true" translate="no" style={{ "--wide": widthOf(smoots.amount) } as CSSProperties}>
          {/* It counts from 2, or it would say "1 miles" on the way. */}
          {write(ready && !isStill() ? Math.max(Math.min(2, amount), shown) : amount)}
          {/* The header turns solid here, before the number goes under it. */}
          <span className="anchor" data-scene="night" />
        </p>
        <div className="far-words">
          {/* Read all of it, or near Seattle, where the number can stay the same, it only says the unit. */}
          <p aria-live={ready ? "polite" : "off"} aria-atomic="true">
            <span className="sr-only" translate="no">{write(amount)}</span> <Words say={words} real />
          </p>
          {/* Holds the place of the longest words, so the number stays put. */}
          <p aria-hidden="true">
            <Words say={smoots.words} />
          </p>
        </div>
        <div className="far-foot">
          <div className="far-units" role="group" aria-label="Units">
            {units.map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={name === unit}
                onMouseDown={letGo}
                onClick={() => setUnit(name)}
              >
                {name}
              </button>
            ))}
          </div>
          {known && <p className="far-guess">It’s a guess from your IP address, so it can be off.</p>}
        </div>
      </div>
    </section>
  );
}
