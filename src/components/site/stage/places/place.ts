import type { Camera } from "../terrain/camera";
import type { Assets, Light, Look } from "../terrain/engine";
import { rainier } from "./rainier";

type Framing = Omit<Camera, "pitch" | "curve">;

/** Somewhere the site can open on. Everything about it lives in one file. */
export type Place = {
  /** Shown under the opening. */
  caption: string;
  /** Describes the share image. */
  alt: string;
  /** The part of the picture that stays in view when a window crops it, 0 to 1 from the top left. */
  focus: [number, number];
  /** Folder of the pictures shown while the live view loads: opening, opening-tall, closing, closing-tall. */
  stills: string;
  light: Light;
  /** `wide` is framed at 1440x900 and `tall` at 390x844. Other sizes crop those. */
  opening: { wide: Framing; tall: Framing; look: Pick<Look, "exposure" | "head" | "foot" | "footRange"> };
  /** The same place after sunset, behind the last screen. */
  closing: { wide: Framing; tall: Framing; look: Pick<Look, "exposure" | "foot" | "footRange"> };
  desktop: Assets;
  phone: Assets;
};

/** To open somewhere else, write another file like rainier.ts and name it here. */
export const place: Place = rainier;
