"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { shots, sizesOf } from "@/content/about";
import { keepFocus } from "../focus";
import { createMouse } from "../mouse";
import { arrive, load, near } from "./near";

const place = ([x, y]: readonly [number, number]) => `${x}% ${y}%`;

/**
 * His photos, side by side, with one open. On a screen that's taller than it's wide, they're on top of each other instead.
 * Pointing at another one, tapping it or tabbing to it opens that one, and the rest slide shut.
 */
export default function Shots() {
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(0);

  useEffect(() => {
    const el = list.current!;
    const leaving = new AbortController();
    const { signal } = leaving;
    let waiting = 0;
    const show = (event: Event) => {
      window.clearTimeout(waiting);
      const index = [...el.children].findIndex((item) => item.contains(event.target as Node));
      if (index >= 0) setOpen(index);
    };
    const point = (event: PointerEvent) => {
      // A mouse on its way across them isn't pointing at any.
      window.clearTimeout(waiting);
      waiting = window.setTimeout(show, 60, event);
    };
    const mouse = createMouse();
    mouse.follow(el, point, signal);
    // They move under a mouse that isn't moving when the page scrolls, and when another one opens.
    window.addEventListener("scroll", mouse.rest, { signal, passive: true });
    el.addEventListener("pointerleave", () => window.clearTimeout(waiting), { signal });
    el.addEventListener(
      "click",
      (event) => {
        mouse.rest();
        show(event);
      },
      { signal },
    );
    el.addEventListener(
      "focusin",
      (event) => {
        if (!arrive(event)) return;
        mouse.rest();
        show(event);
      },
      { signal },
    );
    const stop = near(el, { rootMargin: "200% 0px" }, () => load(el));
    return () => {
      leaving.abort();
      stop();
      window.clearTimeout(waiting);
    };
  }, []);

  return (
    <ul ref={list} className="shots" aria-label="Photos">
      {shots.map(({ file, widths, ratio, alt, column, row, phone }, i) => (
        <li key={file} data-open={i === open ? "" : undefined}>
          {/* The photo in it can't name it until it loads. */}
          <button type="button" aria-label={alt} aria-pressed={i === open} onMouseDown={keepFocus}>
            <picture>
              {phone && <source media="(max-width: 640px)" srcSet={`/about/${phone.file}.avif`} />}
              <img
                src={`/about/${file}-${widths[0]}.avif`}
                srcSet={sizesOf({ file, widths })}
                sizes={`(max-aspect-ratio: 4/5) max(100vw, ${Math.round(33 * ratio)}vh), max(62vw, ${Math.round(74 * ratio)}vh)`}
                alt={alt}
                loading="lazy"
                decoding="async"
                style={{ "--column": place(column), "--row": place(row), "--phone": place(phone?.row ?? row) } as CSSProperties}
              />
            </picture>
          </button>
        </li>
      ))}
    </ul>
  );
}
