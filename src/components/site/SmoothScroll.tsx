"use client";

import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { useLayoutEffect } from "react";
import { setDriver, wheel } from "./frame";

/** Gives the wheel some weight. Touch, keyboard and reduced motion keep the browser's own scrolling. */
export default function SmoothScroll() {
  // Layout effect, so it lets go of the old page before the next one sets its scroll position.
  useLayoutEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lenis: Lenis = new Lenis({
      lerp: 0.1,
      virtualScroll: ({ event, deltaX, deltaY }) => {
        const scrolls = event.type === "wheel" && !event.ctrlKey && Math.abs(deltaY) > Math.abs(deltaX);
        if (!scrolls || !wheel.take?.(deltaY, event.timeStamp, lenis)) return true;
        event.preventDefault();
        return false;
      },
    });
    setDriver(lenis);

    const follow = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const link = (event.target as Element).closest?.("a");
      if (!link?.hash || link.origin !== location.origin || link.pathname !== location.pathname) return;
      const target = document.getElementById(link.hash.slice(1));
      if (!target) return;
      event.preventDefault();
      const distance = Math.abs(target.getBoundingClientRect().top);
      // Nearby links glide. Far ones jump, so nobody waits through the whole page.
      lenis.scrollTo(target, distance > window.innerHeight * 2.5 ? { immediate: true } : { duration: 1.4 });
      history.pushState(null, "", link.hash);
      target.focus({ preventScroll: true });
    };
    // Capture, so this runs before Next's own link handler jumps to the anchor.
    document.addEventListener("click", follow, true);
    return () => {
      document.removeEventListener("click", follow, true);
      setDriver(null);
      lenis.destroy();
    };
  }, []);
  return null;
}
