// The two MEDEVAC Black Hawks that cross in front of the mountain.
import { photo } from "@/content/photo";
import { createFlight } from "./engine";
import { loadModel } from "./model";
import { crossing, fit, pair, type Crossing } from "./path";

/** The first one comes into view this long after the photo is ready, in seconds. */
const START = 1.3;
/** Once the second one has left, how long until they come back. */
const BREAK = 45;

/** Fetches the aircraft. It gives back null where the browser can't draw them. */
export async function loadPair(canvas: HTMLCanvasElement, signal: AbortSignal) {
  const model = await loadModel(photo.pair.model, signal);
  const flight = signal.aborted ? null : createFlight(canvas, model);
  if (!flight) return null;
  /** Seconds since the first one came into view. */
  let clock = -START;
  let path: Crossing | undefined;
  let shape = "";
  let crop: "wide" | "tall" = "wide";
  let box: [number, number] = [0, 0];

  return {
    startOver() {
      clock = -START;
    },
    /** Moves them along. True while they are in view. */
    fly(dt: number) {
      clock += dt;
      if (!path) return true;
      if (clock > path.seconds + BREAK) clock = 0;
      return clock > 0 && clock < path.seconds;
    },
    /** Draws them over `picture`, which has grown by `push`, and above the words in `foot`. */
    draw(picture: HTMLElement, foot: HTMLElement | null, width: number, height: number, push: number, hour: number) {
      const now = [width, height, window.devicePixelRatio].join();
      if (now !== shape || !path) {
        shape = now;
        crop = window.matchMedia("(max-aspect-ratio: 4/5)").matches ? "tall" : "wide";
        box = [picture.offsetWidth, picture.offsetHeight];
        path = crossing(crop, ...box, height, foot?.offsetTop ?? height);
        flight.resize(path.room);
      }
      const shown = !flight.lost && clock > 0 && clock < path.seconds;
      canvas.hidden = false;
      canvas.style.opacity = shown ? picture.style.opacity : "0";
      if (shown) flight.render(pair(clock, path), fit(crop, ...box, push), hour);
    },
    dispose: flight.dispose,
  };
}
export type Pair = NonNullable<Awaited<ReturnType<typeof loadPair>>>;
