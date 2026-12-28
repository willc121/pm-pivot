/** One animation loop for the whole page, so the camera, text and header always agree on the scroll position. */
export type Frame = {
  now: number;
  /** Seconds since the last frame. */
  dt: number;
  scroll: number;
  width: number;
  /** The tallest the screen gets. Stays put while phone toolbars slide in and out. */
  height: number;
  /** How much of that height a phone's toolbars can cover. */
  toolbar: number;
};
type Listener = (frame: Frame) => void;

const listeners = new Set<Listener>();
let driver: { raf: (now: number) => void; reset: () => void } | null = null;
let request = 0;
let last = 0;
let size = { width: 0, height: 0, toolbar: 0 };

function measure() {
  const ruler = document.createElement("div");
  ruler.style.cssText = "position:fixed;top:0;visibility:hidden;height:100lvh";
  document.body.append(ruler);
  const height = ruler.offsetHeight;
  ruler.style.height = "100svh";
  size = { width: document.documentElement.clientWidth, height, toolbar: height - ruler.offsetHeight };
  ruler.remove();
}

function tick(now: number) {
  request = requestAnimationFrame(tick);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  driver?.raf(now);
  const frame = { now, dt, scroll: window.scrollY, ...size };
  listeners.forEach((listener) => listener(frame));
}

export function onFrame(listener: Listener) {
  if (!listeners.size) {
    measure();
    window.addEventListener("resize", measure);
    last = performance.now();
    request = requestAnimationFrame(tick);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    cancelAnimationFrame(request);
    window.removeEventListener("resize", measure);
  };
}

/** Runs before the listeners. The smooth scroller moves the page here. */
export function setDriver(next: typeof driver) {
  driver = next;
}

/** The smooth scroller, for whoever moves the page. In pixels. */
export type Page = {
  readonly scroll: number;
  /** Where slow scrolling is headed. During a glide it's simply where the page is. */
  readonly targetScroll: number;
  readonly isScrolling: boolean | string;
  scrollTo: (to: number, how: { duration: number; easing: (t: number) => number } | { immediate: true }) => void;
};
/** How a page with stops handles the wheel, the keyboard and links to its own places. */
export type Steering = {
  /** Takes one wheel event, and returns how much of it is left for the page to scroll. */
  wheel: (delta: number, at: number, page: Page) => number;
  /** Page Down, Page Up or Space, which way it goes, and whether the key is held down. False leaves it to the browser. */
  step: (way: number, page: Page, held: boolean) => boolean;
  /** Goes to a place a link points to, in pixels from the top. False leaves it to the page. */
  reach?: (top: number, page: Page) => boolean;
  /** Tab has ended the push of the wheel that was going on, so the next movement is a new one. */
  forget: () => void;
};
let steering: Steering | null = null;
export const steeredBy = () => steering;
/** Hands the scrolling over to part of a page, and returns a way to give it back. */
export function steer(next: Steering) {
  steering = next;
  return () => {
    if (steering === next) steering = null;
  };
}

/** When the page opened, or last started over. */
export const opened = { at: 0 };

/** Goes straight to a place, even in the middle of a glide. In pixels from the top. */
export function jump(top: number) {
  driver?.reset();
  window.scrollTo({ top, behavior: "instant" });
}
/** Goes straight back to the top, as if the page had just opened. */
export function startOver() {
  jump(0);
  opened.at = performance.now();
}

export const clamp = (x: number, low = 0, high = 1) => Math.max(low, Math.min(high, x));
export const isStill = () => document.documentElement.hasAttribute("data-still");
/** Wide enough to pin the project list. Matches the breakpoint in main.css. */
export const PINNED = "(min-width: 861px)";
/** Phones and tablets, where the browser does the scrolling and the stopping. Matches the stylesheets. */
export const TOUCH = "(hover: none) and (pointer: coarse)";
/** A phone held upright, where each project gets a screen of its own. Matches main.css. */
export const UPRIGHT = `${TOUCH} and (max-width: 640px) and (orientation: portrait)`;
