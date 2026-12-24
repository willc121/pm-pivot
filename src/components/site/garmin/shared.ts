/** Where the chart was on the page someone just left, so the Garmin page can pick it up from there. */
export type Seen = {
  chart: DOMRect;
  /** The project's name in the homepage list. */
  name?: DOMRect;
  /** False if another picture was showing. */
  visible: boolean;
  at: number;
};
let seen: Seen | null = null;

export function leave(plot: HTMLElement) {
  const item = plot.closest("[data-reveal]");
  const picture = plot.closest(".picture");
  seen = {
    chart: plot.getBoundingClientRect(),
    name: item?.querySelector(".name")?.getBoundingClientRect(),
    visible: !!picture && Number(getComputedStyle(picture).opacity) > 0.5,
    at: performance.now(),
  };
}

export const arrivedFrom = () => (seen && performance.now() - seen.at < 1000 ? seen : null);
