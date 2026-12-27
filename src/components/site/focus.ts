/** What had the focus when the window lost it. Coming back gives it back, as if someone had just moved it there. */
let left: Element | null = null;
let returning = false;
if (typeof window !== "undefined") {
  // Firefox doesn't send a blur when it puts the page away for Back or Forward.
  for (const type of ["blur", "pagehide"]) window.addEventListener(type, () => (left = document.activeElement));
  window.addEventListener("focus", () => {
    returning = true;
    setTimeout(() => (returning = false));
  });
}

/** Whether the focus is only being given back. Nothing should move then. Closing the find bar gives it to what was found. */
export const isReturning = () => returning && document.activeElement === left;

/** Whether someone just got here with the keyboard, so the page should come along. */
export const tabbedTo = (el: Element) => !isReturning() && el.matches(":focus-visible");

/**
 * For a button's `onMouseDown`. Any press gives it the focus, even a right-click or a drag. This lets go, so Space moves the
 * page again. Tab still goes on from there. Someone on the keyboard keeps their place.
 */
export function letGo({ currentTarget: button }: { currentTarget: HTMLElement }) {
  // The browser gives it the focus just after this.
  setTimeout(() => button.matches(":focus-visible") || button.blur());
}
