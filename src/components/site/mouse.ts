type Spot = { clientX: number; clientY: number };

/** How many pixels it has to go. A hand on a mouse is never quite still. */
const FAR = 4;

/**
 * Tells a mouse that moved from a page that moved under it. Browsers send the same events for both, so this goes by where
 * the mouse is.
 */
export function createMouse() {
  let seen: Spot | undefined;
  let from: Spot | undefined;
  let moved = false;
  const mouse = {
    /** It really moved, anywhere on the page. */
    see({ clientX, clientY }: Spot) {
      seen = { clientX, clientY };
    },
    /** Something moved under it. */
    rest() {
      from = seen;
      moved = false;
    },
    /** Whether it has moved since then. */
    moved(at?: Spot) {
      if (!at || moved) return moved;
      // If it hasn't been seen before, this is where it has been resting.
      from ??= { clientX: at.clientX, clientY: at.clientY };
      return (moved = Math.hypot(at.clientX - from.clientX, at.clientY - from.clientY) >= FAR);
    },
    /** Calls `point` when the mouse moves onto part of `el`, but not when that part moves under the mouse. */
    follow(el: HTMLElement, point: (event: PointerEvent) => void, signal: AbortSignal) {
      const isMouse = ({ pointerType }: PointerEvent) => pointerType === "mouse";
      window.addEventListener("pointermove", (event) => isMouse(event) && mouse.see(event), { signal, passive: true });
      el.addEventListener("pointerover", (event) => isMouse(event) && mouse.moved(event) && point(event), { signal });
      const move = (event: PointerEvent) => isMouse(event) && !mouse.moved() && mouse.moved(event) && point(event);
      // Once it moves, it may still be over the same one.
      el.addEventListener("pointermove", move, { signal });
    },
  };
  return mouse;
}
