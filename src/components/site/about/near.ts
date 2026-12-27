import { tabbedTo } from "../focus";

/** Calls `then` once, as soon as some of `el` is this close to the screen, or this much of it is on it. */
export function near(el: Element, how: IntersectionObserverInit, then: () => void) {
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
    observer.disconnect();
    then();
  }, how);
  observer.observe(el);
  return () => observer.disconnect();
}

/** Loads the photos in here. Browsers can start sooner than anyone needs, or too late for a flick, so they wait for this. */
export function load(el: HTMLElement) {
  el.dataset.near = "";
  el.querySelectorAll("img").forEach((photo) => (photo.loading = "eager"));
}

/** Someone tabbed to something in here, so its whole screen comes into view, exactly where a scroll would stop. */
export function arrive({ target }: FocusEvent) {
  const el = target as HTMLElement;
  if (!tabbedTo(el)) return false;
  el.closest("section")!.scrollIntoView({ behavior: "instant", block: "start" });
  // With very large text, a screen can be too tall to show all of it.
  el.scrollIntoView({ behavior: "instant", block: "nearest" });
  return true;
}
