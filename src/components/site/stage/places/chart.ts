import type { Assets, Box, Light } from "../terrain/engine";

// The ground under the MEDEVAC C2 map: northern Afghanistan, on Hangar's chart plane.
// Built from AWS Terrain Tiles (SRTM and GMTED2010). Boxes are west, south, east, north in km.
const CHART: Box = [-140, -150, 940, 410];
const url = (name: string) => `/terrain/${name}`;

const light: Light = {
  sun: 280,
  sky: { cool: [0.05, 0.076, 0.124], warm: [0.3, 0.142, 0.074], high: [0.0036, 0.006, 0.012] },
  haze: [0.038, 0.74],
  glow: [2.7, 5],
  stored: [1.6, 2, 1.5],
  flattens: true,
};

const levels: Assets["levels"] = [
  { image: url("chart-h.webp"), box: CHART, step: 1.5, unit: 0.012, needs: { home: 2, medevac: 1 } },
];

export const chart = {
  light,
  desktop: {
    layers: [
      { image: url("chart.avif"), box: CHART, needs: { home: 2, medevac: 1 } },
      { image: url("wide.avif"), box: [-40, -95, 620, 325], needs: { home: 2, medevac: 1 } },
      { image: url("middle.avif"), box: [150, 78, 452, 232], fade: [0.2, 0.34], needs: { medevac: 2 } },
      { image: url("pickup.avif"), box: [-14, 120, 172, 240], fade: [0.136, 0.215], needs: { medevac: 2 } },
    ],
    levels,
  },
  phone: {
    layers: [
      { image: url("chart-m.avif"), box: CHART, needs: { home: 2, medevac: 1 } },
      { image: url("middle-m.avif"), box: [140, 60, 455, 280], fade: [0.34, 0.6], needs: { medevac: 2 } },
      { image: url("pickup-m.avif"), box: [-75, 105, 190, 275], fade: [0.34, 0.6], needs: { medevac: 2 } },
    ],
    levels,
  },
} satisfies { light: Light; desktop: Assets; phone: Assets };
