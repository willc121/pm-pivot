/** Where a picture was on the page someone just left, so the next page can pick it up from there. */
export type Seen = {
  picture: DOMRect;
  /** The project's name in the homepage list. */
  name?: DOMRect;
  /** False if another picture was showing. */
  visible: boolean;
  at: number;
};
const seen = new Map<string, Seen>();

export function leave(id: string, el: HTMLElement) {
  const item = el.closest("[data-reveal]");
  const picture = el.closest(".picture");
  seen.set(id, {
    picture: el.getBoundingClientRect(),
    name: item?.querySelector(".name")?.getBoundingClientRect(),
    visible: !!picture && Number(getComputedStyle(picture).opacity) > 0.5,
    at: performance.now(),
  });
}

export function arrivedFrom(id: string) {
  const from = seen.get(id);
  return from && performance.now() - from.at < 1000 ? from : null;
}

/** Moves something in from its place on the last page. Pictures change size on the way. */
export function glide(el: Element, from: DOMRect | undefined, resize = false) {
  if (!from) return;
  const to = el.getBoundingClientRect();
  const scale = resize ? from.width / to.width : 1;
  const start = `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${scale})`;
  el.animate([{ transform: start, transformOrigin: "0 0" }, { transform: "none", transformOrigin: "0 0" }], {
    duration: 800,
    easing: "cubic-bezier(0.2, 0.7, 0.2, 1)",
  });
}
