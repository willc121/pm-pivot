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
  return {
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
  };
}
