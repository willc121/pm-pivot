import { clamp } from "../frame";

/** How far from the middle of a handle still counts as on it, in pixels. A finger isn't as exact as a mouse. */
const NEAR = { mouse: 14, finger: 28 };
/** How far a finger goes before it's clear which way it's going, in pixels. */
const SLOP = 5;

/**
 * Lets someone move a slider with a mouse or a finger. On a phone the browser's own way isn't enough: some of them only move if you hit
 * the handle, and then a swipe up or down that starts on it doesn't move the page. Returns a way to undo it.
 */
export function grab(slider: HTMLElement, tell: { move: (part: number) => void; drop: () => void }) {
  const [track, handle] = ["track", "handle"].map((name) => slider.querySelector<HTMLElement>(`.decide-${name}`)!);
  const middle = () => {
    const { left, width } = handle.getBoundingClientRect();
    return left + width / 2;
  };
  let done = () => {};
  const down = (start: PointerEvent) => {
    const finger = start.pointerType === "touch";
    // With Control it's a right-click on a Mac.
    if (start.button || start.ctrlKey || !start.isPrimary) return;
    const onTrack = track.contains(start.target as Node);
    // A finger can start anywhere on it, because only going sideways moves it.
    if (!finger && !onTrack) return;
    done();
    /** Where on the handle they have hold of it. If that isn't on it, it comes to them. */
    const near = start.clientX - middle();
    const on = Math.abs(near) <= NEAR[finger ? "finger" : "mouse"];
    const off = on ? near : 0;
    let moving = false;
    const go = ({ clientX }: PointerEvent) => {
      moving = true;
      slider.dataset.held = "";
      const { left, width } = track.getBoundingClientRect();
      tell.move(clamp((clientX - off - left) / width));
    };
    const move = (event: PointerEvent) => {
      if (event.pointerId !== start.pointerId) return;
      if (!moving) {
        const [x, y] = [Math.abs(event.clientX - start.clientX), Math.abs(event.clientY - start.clientY)];
        // Up or down is for the page, and then the browser takes it from here.
        if (x < SLOP || x < y) return;
      }
      go(event);
    };
    const end = (event: PointerEvent) => {
      if (event.pointerId !== start.pointerId) return;
      // A tap on the line brings the handle there.
      if (event.type === "pointerup" && !moving && !on && onTrack) go(event);
      done();
      if (moving) tell.drop();
    };
    const events = { pointermove: move, pointerup: end, pointercancel: end, lostpointercapture: end };
    const each = (what: "addEventListener" | "removeEventListener") =>
      Object.entries(events).forEach(([name, listener]) => slider[what](name, listener as EventListener));
    done = () => {
      each("removeEventListener");
      delete slider.dataset.held;
      done = () => {};
    };
    each("addEventListener");
    slider.setPointerCapture(start.pointerId);
    if (!finger) go(start);
  };
  slider.addEventListener("pointerdown", down);
  return () => {
    done();
    slider.removeEventListener("pointerdown", down);
  };
}
