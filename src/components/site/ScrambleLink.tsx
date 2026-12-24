"use client";

import Link from "next/link";
import { clamp, isStill, onFrame } from "./frame";

/** The same symbols as on the old site. */
const SYMBOLS = "!<>-_\\/[]{}=+*^?#________";
/** Until the last letter lands, in milliseconds. */
const DURATION = 410;

/** The one word that is playing, and how to put it back. */
let playing: { href: string; end: () => void } | null = null;
/** Whether the last press was a finger or a pen. */
let tapped = false;

/** Puts a word back at once, if it is the one playing. */
function stop(href: string) {
  if (playing?.href !== href) return;
  playing.end();
  playing = null;
}

/** Flickers a word through symbols while it settles from left to right. Every copy of the link shows the same ones. */
function play(href: string, word: string) {
  if (playing) stop(playing.href);
  if (isStill()) return;
  const layers = document.querySelectorAll(`a[href="${href}"] > .symbols`);
  const start = performance.now();
  const off = onFrame(({ now }) => {
    const t = clamp((now - start) / DURATION);
    if (t === 1) return stop(href);
    const settled = Math.floor(t * word.length);
    const symbols = [...word.slice(settled)].map(() => SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)]);
    for (const layer of layers) {
      const cells = symbols.map((symbol) => Object.assign(document.createElement("span"), { textContent: symbol }));
      layer.replaceChildren(word.slice(0, settled), ...cells);
    }
  });
  playing = {
    href,
    end() {
      off();
      layers.forEach((layer) => layer.replaceChildren());
    },
  };
}

type Props = { href: string; children: string; tabIndex?: number; target?: string; rel?: string };

/** A link that scrambles on hover, on keyboard focus and after a tap. The real word stays in place throughout. */
export default function ScrambleLink({ href, children, ...rest }: Props) {
  // The header is drawn twice. A pointer passing from one copy to the other hasn't left the word.
  const isCopy = (other: EventTarget | null) => !!(other as Element | null)?.closest?.(`a[href="${href}"]`);
  return (
    <Link
      {...rest}
      href={href}
      className="scramble"
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse" && !isCopy(event.relatedTarget)) play(href, children);
      }}
      onPointerLeave={(event) => {
        if (!isCopy(event.relatedTarget)) stop(href);
      }}
      onFocus={(event) => {
        if (event.currentTarget.matches(":focus-visible")) play(href, children);
      }}
      // Opening a section moves focus there, often with the pointer still on the word.
      onBlur={() => {
        if (!document.querySelector(`a[href="${href}"]:hover`)) stop(href);
      }}
      onPointerDown={(event) => {
        tapped = event.pointerType !== "mouse";
      }}
      // iOS can drop a tap if the page changes before the click, so touch waits for it.
      onClick={() => {
        if (tapped) play(href, children);
        tapped = false;
      }}
    >
      <span className="symbols" aria-hidden="true" />
      <span>{children}</span>
    </Link>
  );
}
