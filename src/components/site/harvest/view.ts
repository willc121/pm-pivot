import type { Room } from "./letters";

export type Point = [x: number, y: number];

/** The same as in main.css. */
export const NIGHT = "#07090d";
export const BONE = "#f4f4f1";
export const SIGNAL = "#f4702f";

/** The screen, in CSS pixels. */
export type View = {
  w: number;
  /** The part of the screen a phone's toolbars never cover, and the most there ever is. */
  h: number;
  H: number;
  dpr: number;
  /** The site's header. On screens without much height it steps aside during the shot, so the wall gets all of it. */
  bar: number;
  full: boolean;
  edge: number;
  /** Phones put one side above the other. */
  stacked: boolean;
  /** One of the wall's letters, once it's close enough to read. */
  cell: number;
  row: number;
  /** The wall's top, and where the panel with the year starts. */
  ceiling: number;
  floor: number;
  /** Where the two sides meet, and the middle of each. */
  seam: number;
  spots: Point[];
  /** Where the visitor's typing goes. */
  type: Room & { top: number };
  mono: string;
};
