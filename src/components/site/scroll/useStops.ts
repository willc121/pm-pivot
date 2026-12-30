"use client";

import { useEffect } from "react";
import { isStill, steer, TOUCH } from "../frame";
import { createStops } from "./stops";
import type { Moment, Timeline } from "./timeline";

/**
 * Stops the page at every moment of its story, and then at every part after it. This is for the wheel and the keyboard. On a
 * touch screen the browser does it, at the places in Marks.tsx.
 */
export function useStops({ moments }: Timeline) {
  useEffect(() => {
    // Each part says how many seconds it takes to get there.
    const parts = [...document.querySelectorAll<HTMLElement>("main > [data-takes], main > section > .mark[data-takes]")];
    const touch = window.matchMedia(TOUCH);
    let after: Moment[] = [];
    const measure = () => {
      const screen = window.innerHeight;
      const end = document.documentElement.scrollHeight - screen;
      const tops = parts.map((el) => Math.min(end, el.getBoundingClientRect().top + window.scrollY));
      after = parts.map((el, i) => {
        const from = tops[i] / screen;
        const to = Math.max(from, (tops[i + 1] ?? end + screen) / screen - 1);
        // The last one stops where the page ends, unless there's much more of it than fits.
        const ends = !tops[i + 1] && to - from < 0.12;
        // The space below its last words doesn't have to fit.
        const spare = tops[i + 1] ? parseFloat(getComputedStyle(el).paddingBottom) / screen : 0;
        const reads = !ends && to - from > spare + 0.01;
        el.toggleAttribute("data-tall", reads);
        el.toggleAttribute("data-ends", ends);
        return { at: ends ? to : from, from, to, takes: Number(el.dataset.takes), reads };
      });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    measure();

    const stops = createStops(
      () => [...moments, ...after],
      () => window.innerHeight,
    );
    const stopping = () => !touch.matches && !isStill();
    const letGo = steer({
      wheel: (delta, at, page) => (stopping() ? stops.wheel(delta, at, page) : delta),
      step: (way, page, held) => stopping() && stops.step(way, page, held),
      reach: (top, page) => stopping() && stops.reach(top, page),
      forget: stops.forget,
    });
    return () => {
      letGo();
      observer.disconnect();
    };
  }, [moments]);
}
