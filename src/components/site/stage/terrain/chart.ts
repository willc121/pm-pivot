import type { Box, Layer } from "./engine";

// The ground under the MEDEVAC C2 map: northern Afghanistan, on Hangar's chart plane.
// Built from AWS Terrain Tiles (SRTM and GMTED2010). Boxes are west, south, east, north in km.
const CHART: Box = [-140, -150, 940, 410];
const url = (name: string) => `/terrain/${name}`;

export const desktop: Layer[] = [
  { image: url("chart.avif"), box: CHART, needs: { home: 1, medevac: 1 } },
  { image: url("wide.avif"), box: [-40, -95, 620, 325], needs: { home: 1, medevac: 1 } },
  { image: url("middle.avif"), box: [150, 78, 452, 232], fade: [0.2, 0.34], needs: { medevac: 2 } },
  { image: url("pickup.avif"), box: [-14, 120, 172, 240], fade: [0.136, 0.215], needs: { medevac: 2 } },
];

export const phone: Layer[] = [
  { image: url("chart-m.avif"), box: CHART, needs: { home: 1, medevac: 1 } },
  { image: url("middle-m.avif"), box: [140, 60, 455, 280], fade: [0.34, 0.6], needs: { medevac: 2 } },
  { image: url("pickup-m.avif"), box: [-75, 105, 190, 275], fade: [0.34, 0.6], needs: { medevac: 2 } },
];
