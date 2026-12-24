// Built from AWS Terrain Tiles (SRTM and GMTED2010). Boxes are west, south, east, north in km on Hangar's chart plane.
import type { Assets, Box, Level } from "./engine";

const CHART: Box = [-140, -150, 940, 410];
const RANGE: Box = [430, 30, 610, 220];
const NEAR: Box = [518, 88, 574, 140];
const SLOPES: Box = [518, 88, 564, 132];
const url = (name: string) => `/terrain/${name}`;

const chartLevel: Level = { image: url("chart-h.webp"), box: CHART, step: 1.5, unit: 0.012, needs: { home: 1, medevac: 1 } };

export const desktop: Assets = {
  layers: [
    { image: url("chart.avif"), box: CHART, needs: { home: 1, medevac: 1 } },
    { image: url("wide.avif"), box: [-40, -95, 620, 325], needs: { home: 2, medevac: 1 } },
    { image: url("middle.avif"), box: [150, 78, 452, 232], fade: [0.2, 0.34], needs: { home: 2, medevac: 2 } },
    { image: url("range.avif"), box: RANGE, fade: [0.08, 0.135], needs: { home: 1 } },
    { image: url("pickup.avif"), box: [-14, 120, 172, 240], fade: [0.136, 0.215], needs: { home: 3, medevac: 2 } },
    { image: url("near.avif"), box: SLOPES, fade: [0.029, 0.05], needs: { home: 1 } },
  ],
  levels: [
    chartLevel,
    { image: url("range-h.webp"), box: RANGE, step: 0.18, unit: 0.006, needs: { home: 1 } },
    { image: url("near-h.webp"), box: NEAR, step: 0.07, unit: 0.003, needs: { home: 1 } },
  ],
};

export const phone: Assets = {
  layers: [
    { image: url("chart-m.avif"), box: CHART, needs: { home: 1, medevac: 1 } },
    { image: url("middle-m.avif"), box: [140, 60, 455, 280], fade: [0.34, 0.6], needs: { home: 2, medevac: 2 } },
    { image: url("range-m.avif"), box: RANGE, fade: [0.2, 0.34], needs: { home: 1 } },
    { image: url("pickup-m.avif"), box: [-75, 105, 190, 275], fade: [0.34, 0.6], needs: { home: 3, medevac: 2 } },
    { image: url("near-m.avif"), box: SLOPES, fade: [0.06, 0.1], needs: { home: 1 } },
  ],
  levels: [
    chartLevel,
    { image: url("range-m-h.webp"), box: RANGE, step: 0.27, unit: 0.008, needs: { home: 1 } },
    { image: url("near-m-h.webp"), box: NEAR, step: 0.1, unit: 0.004, needs: { home: 1 } },
  ],
};
