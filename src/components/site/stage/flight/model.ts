// Unpacks public/rainier/black-hawk.bin and shapes the rotor blades.

/** Bytes per corner: position (3 x 16 bits), normal, light (2 x 8 bits each), what it's made of, one spare. */
export const STRIDE = 12;

export type Model = {
  corners: Uint8Array;
  triangles: Uint16Array;
  /** The box the positions are measured in, in meters. */
  low: number[];
  size: number[];
};

const back = (n: number) => (n >> 1) ^ -(n & 1);

/** Everything is stored as the difference from the one before, one plane per value, which packs to 55 KB. */
export async function loadModel(url: string, signal: AbortSignal): Promise<Model> {
  const response = await fetch(url, { signal });
  if (!response.ok || !response.body) throw new Error(`${url} returned ${response.status}`);
  const unpacked = response.body.pipeThrough(new DecompressionStream("gzip"));
  const data = new DataView(await new Response(unpacked).arrayBuffer());
  const [count, faces] = [data.getUint16(0, true), data.getUint16(2, true)];
  const [low, high] = [0, 3].map((from) => [0, 1, 2].map((i) => data.getFloat32(4 + (from + i) * 4, true)));

  let at = 28;
  const plane = (length: number) => {
    const from = at;
    at += length;
    return (i: number) => data.getUint8(from + i);
  };
  const corners = new Uint8Array(count * STRIDE);
  const words = new Uint16Array(corners.buffer);
  for (const axis of [0, 1, 2]) {
    const [small, large] = [plane(count), plane(count)];
    for (let i = 0, value = 0; i < count; i++) {
      value += back(small(i) | (large(i) << 8));
      words[(i * STRIDE) / 2 + axis] = Math.round((value * 65535) / 4095);
    }
  }
  for (const [offset, steps] of [[6, 120], [7, 120], [8, 60], [9, 60], [10, 0]] as const) {
    const step = plane(count);
    for (let i = 0, value = 0; i < count; i++) {
      value = (value + step(i)) & 255;
      corners[i * STRIDE + offset] = steps ? Math.round((value * 255) / steps) : value;
    }
  }
  const triangles = new Uint16Array(faces * 3);
  const parts = [0, 1, 2].map(() => [plane(faces), plane(faces)]);
  for (let i = 0, first = 0; i < faces; i++) {
    const [a, b, c] = parts.map(([small, large]) => small(i) | (large(i) << 8));
    first += a;
    triangles[i * 3] = first;
    triangles[i * 3 + 1] = first + back(b);
    triangles[i * 3 + 2] = first + back(b) + back(c);
  }
  return { corners, triangles, low, size: high.map((top, i) => top - low[i]) };
}

/** One slice of a blade: distance from the hub, width, thickness, twist in degrees, how far it's swept back, height. */
type Slice = readonly [number, number, number, number, number, number];

/** The HH-60M's wide main blades. They flex upward as they carry the weight, and their tips bend back and down. */
const main: Slice[] = [
  [0.45, 0.2, 0.16, 12, 0, 0],
  [0.95, 0.24, 0.13, 12, 0, 0.015],
  [1.3, 0.54, 0.075, 17, 0, 0.03],
  [2.4, 0.571, 0.06, 15, 0, 0.085],
  [3.6, 0.571, 0.055, 12.5, 0, 0.155],
  [4.8, 0.571, 0.052, 10, 0, 0.235],
  [6, 0.571, 0.05, 7.5, 0, 0.325],
  [7, 0.571, 0.05, 5.5, 0, 0.405],
  [7.7, 0.571, 0.048, 4.5, 0.01, 0.462],
  [7.92, 0.52, 0.042, 4, 0.11, 0.42],
  [8.18, 0.36, 0.03, 3.5, 0.27, 0.325],
];
const tail: Slice[] = [
  [0.12, 0.13, 0.07, 10, 0, 0],
  [0.4, 0.14, 0.06, 10, 0, 0],
  [0.52, 0.25, 0.035, 12, 0, 0],
  [1.1, 0.25, 0.03, 9, 0, 0],
  [1.67, 0.25, 0.025, 6, 0, 0],
];

/** Position, then normal, for every corner of one blade as plain triangles. x is out, y is up, z leads. */
function shape(slices: Slice[]) {
  // Around each slice: leading edge, top, trailing edge, bottom.
  const ring = [[0.25, 0, 1, 0.15], [-0.1, 0.5, 0.1, 1], [-0.75, 0, -1, 0.1], [-0.1, -0.5, 0.1, -1]];
  const corner = ([out, width, thick, twist, swept, up]: Slice, side: number) => {
    const [z, y, nz, ny] = ring[side % 4];
    const [sin, cos] = [Math.sin((twist * Math.PI) / 180), Math.cos((twist * Math.PI) / 180)];
    const [along, over] = [z * width, y * thick];
    return [out, up + over * cos + along * sin, along * cos - over * sin - swept, 0, ny * cos + nz * sin, nz * cos - ny * sin];
  };
  return slices.slice(1).flatMap((slice, i) =>
    ring.flatMap((_, side) => {
      const [a, b, c, d] = [corner(slices[i], side), corner(slices[i], side + 1), corner(slice, side), corner(slice, side + 1)];
      return [...a, ...c, ...b, ...b, ...c, ...d];
    }),
  );
}

export const blades = { main: new Float32Array(shape(main)), tail: new Float32Array(shape(tail)) };
