/** Coming back to the window or the tab gives the focus back too, as if someone had just moved it there. */
let returning = false;
if (typeof window !== "undefined")
  window.addEventListener("focus", () => {
    returning = true;
    setTimeout(() => (returning = false));
  });

/** Whether the focus is only being given back. Nothing should move then. */
export const isReturning = () => returning;

/** Whether someone just got here with the keyboard, so the page should come along. */
export const tabbedTo = (el: Element) => !returning && el.matches(":focus-visible");

/** For a button's `onMouseDown`. Clicking it doesn't take the focus, so Space still moves the page after that. */
export function keepFocus(event: { preventDefault: () => void }) {
  event.preventDefault();
  // Like a click anywhere else on the page, it does let go of what had it.
  (document.activeElement as HTMLElement | null)?.blur();
}
