import type { Box } from "../terrain/engine";
import type { Place } from "./place";

// Mount Rainier at a summer sunset, from the Seattle side.
// Built from AWS Terrain Tiles (3DEP, 3 m lidar on the mountain). Boxes are west, south, east, north in km from the
// summit. Snow, rock and forest are worked out from the shape of the ground, not from photos.
const NEAR: Box = [-9.2, -1, 5.8, 13.9];
const EAST: Box = [4, -22, 38, 8];
const MID: Box = [-26, -28, 30, 26];
const FAR: Box = [-50, -120, 120, 50];
const RELIEF: Box = [-10, -3.4, 8.4, 15];
const RELIEF_MID: Box = [-28, -40, 52, 26];
const RELIEF_FAR: Box = [-58, -166, 146, 58];
const url = (name: string) => `/terrain/rainier/${name}`;
const needs = { home: 1 } as const;
const far = { image: url("far-h.webp"), box: RELIEF_FAR, step: 0.5, unit: 0.008, needs };

export const rainier: Place = {
  caption: "Mount Rainier, rendered from public elevation data",
  alt: "Mount Rainier at sunset, its snow lit gold above a dark forest, rendered from elevation data.",
  focus: [0.72, 0.5],
  stills: "/terrain/rainier",
  light: {
    sun: 288,
    sky: { cool: [0.056, 0.086, 0.14], warm: [0.3, 0.142, 0.074], high: [0.0034, 0.0056, 0.0118] },
    haze: [0.06, 0.8],
    glow: [2.2, 4.1],
    stored: [1.7, 2.4, 1.25],
    detail: { strength: 0.5, from: [-9.7, 17.5] },
    flattens: false,
  },
  opening: {
    wide: { target: [0, 0, 2.6], distance: 20, heading: 151, focal: 1.62, anchor: [0.745, 0.645] },
    tall: { target: [0, 0, 2.6], distance: 20, heading: 151, focal: 3.1, anchor: [0.57, 0.625] },
    look: { exposure: 1.2, head: 0.3, foot: 0.22, footRange: [0.74, 1] },
  },
  closing: {
    wide: { target: [0, 0, 2.6], distance: 20, heading: 153, focal: 1.62, anchor: [0.745, 0.735] },
    tall: { target: [0, 0, 2.6], distance: 20, heading: 153, focal: 3.1, anchor: [0.57, 0.72] },
    look: { exposure: 1.35, foot: 0.72, footRange: [0.7, 1] },
  },
  desktop: {
    layers: [
      { image: url("far.avif"), box: FAR, needs },
      { image: url("mid.avif"), box: MID, needs },
      { image: url("east.avif"), box: EAST, fade: [0.02, 0.034], needs },
      { image: url("near.avif"), box: NEAR, fade: [0.014, 0.026], needs },
    ],
    levels: [
      far,
      { image: url("mid-h.webp"), box: RELIEF_MID, step: 0.1, unit: 0.004, needs },
      { image: url("near-h.webp"), box: RELIEF, step: 0.022, unit: 0.002, needs },
    ],
  },
  phone: {
    layers: [
      { image: url("far-m.avif"), box: FAR, needs },
      { image: url("mid-m.avif"), box: MID, needs },
      { image: url("east-m.avif"), box: EAST, fade: [0.034, 0.06], needs },
      { image: url("near-m.avif"), box: NEAR, fade: [0.026, 0.05], needs },
    ],
    levels: [
      far,
      { image: url("mid-m-h.webp"), box: RELIEF_MID, step: 0.15, unit: 0.005, needs },
      { image: url("near-m-h.webp"), box: RELIEF, step: 0.045, unit: 0.003, needs },
    ],
  },
};
