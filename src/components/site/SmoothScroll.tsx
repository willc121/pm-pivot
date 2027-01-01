"use client";

import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { useLayoutEffect } from "react";
import { jump, setDriver, steeredBy } from "./frame";
import { createPushes, QUIET } from "./scroll/pushes";

/** Which way a key moves the page by a screen, or 0 if it does something else where the focus is. */
function stepOf({ key, target, shiftKey, altKey, ctrlKey, metaKey }: KeyboardEvent) {
  const el = target as Element;
  if (ctrlKey || metaKey || el.closest("dialog, select, [contenteditable]")) return 0;
  // On a slider these move the handle. Space does nothing there, so it still moves the page.
  if (key !== " " && el.closest("input[type=range]")) return 0;
  const typing = !!el.closest("textarea, input:not([type=range])");
  // Option with an arrow is Page Down or Page Up on a Mac.
  if (altKey) return typing || !/Mac/.test(navigator.platform) ? 0 : key === "ArrowDown" ? 1 : key === "ArrowUp" ? -1 : 0;
  if (key === " ") return typing || el.closest("button, summary") ? 0 : shiftKey ? -1 : 1;
  return shiftKey ? 0 : key === "PageDown" ? 1 : key === "PageUp" ? -1 : 0;
}

/**
 * Gives the wheel some weight. Touch, the keyboard and reduced motion keep the browser's own scrolling, except that the keys
 * for a whole screen go to the next stop on pages that have them.
 */
export default function SmoothScroll() {
  // Layout effect, so it lets go of the old page before the next one sets its scroll position.
  useLayoutEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const pushes = createPushes();
    let pause = 0;
    const lenis: Lenis = new Lenis({
      lerp: 0.1,
      virtualScroll: (data) => {
        const { event, deltaX, deltaY } = data;
        const scrolls = event.type === "wheel" && !event.ctrlKey && Math.abs(deltaY) > Math.abs(deltaX);
        if (scrolls) {
          // Timers don't run while the page is frozen, so this is a real pause.
          window.clearTimeout(pause);
          pause = window.setTimeout(pushes.rest, QUIET);
        }
        // What's left of a push that Tab has ended.
        if (scrolls && pushes.read(deltaY, event.timeStamp).used) {
          event.preventDefault();
          return false;
        }
        const steering = steeredBy();
        // An open dialog scrolls by itself.
        if (!scrolls || !steering || (event.target as Element).closest?.("[data-lenis-prevent]")) return true;
        data.deltaY = steering.wheel(deltaY, event.timeStamp, lenis);
        if (data.deltaY) return true;
        event.preventDefault();
        return false;
      },
    });
    setDriver(lenis);

    const press = (event: KeyboardEvent) => {
      // Tab ends any scroll that's going on, right where it was headed. The rest of it would leave behind what Tab lands on.
      if (event.key === "Tab") {
        if (lenis.isScrolling === "smooth") jump(lenis["animate"].to);
        pushes.use(event.timeStamp, 500);
        steeredBy()?.forget();
      }
      const way = event.defaultPrevented ? 0 : stepOf(event);
      if (way && steeredBy()?.step(way, lenis, event.repeat)) event.preventDefault();
    };
    const follow = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const link = (event.target as Element).closest?.("a");
      if (!link?.hash || link.origin !== location.origin || link.pathname !== location.pathname) return;
      const target = document.getElementById(link.hash.slice(1));
      if (!target) return;
      event.preventDefault();
      const { top } = target.getBoundingClientRect();
      // Nearby links glide. Far ones jump, so nobody waits through the whole page.
      if (!steeredBy()?.reach?.(top + window.scrollY, lenis))
        lenis.scrollTo(target, Math.abs(top) > window.innerHeight * 2.5 ? { immediate: true } : { duration: 1.4 });
      history.pushState(null, "", link.hash);
      target.focus({ preventScroll: true });
    };
    document.addEventListener("keydown", press);
    // Capture, so this runs before Next's own link handler jumps to the anchor.
    document.addEventListener("click", follow, true);
    return () => {
      document.removeEventListener("keydown", press);
      document.removeEventListener("click", follow, true);
      setDriver(null);
      lenis.destroy();
    };
  }, []);
  return null;
}
