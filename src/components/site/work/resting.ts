/** Somewhere to stop: the top of a part of the page, or the bottom of one that's taller than the screen. In pixels. */
export type Place = { part: unknown; bottom: boolean; at: number };

/**
 * Remembers which part the page is resting on. Every part is as tall as the window, so when the window changes size they all
 * move, and the page would be left between two of them. `places` is where they are right now.
 */
export function createResting(places: () => Place[]) {
  let here: Place | undefined;
  let last = NaN;
  let looked = false;
  return {
    /** Takes every frame. Browsers round the position, so a pixel either way is still the same place. */
    follow(scroll: number) {
      if (!(Math.abs(scroll - last) <= 1)) {
        [last, looked, here] = [scroll, false, undefined];
      } else if (!looked) {
        looked = true;
        here = places().find(({ at }) => Math.abs(at - scroll) < 2);
      }
    },
    /** Where that part is now that the window has changed size. Nothing if the page wasn't resting on one. */
    moved() {
      if (!here) return;
      const { part, bottom } = here;
      const same = places().filter((place) => place.part === part);
      here = same.find((place) => place.bottom === bottom) ?? same[0];
      return (last = here.at);
    },
    forget() {
      here = undefined;
      last = NaN;
    },
  };
}
