/** A size something could take. */
export type Size = { w: number; h: number };
export type Place = Size & { x: number; y: number };

/**
 * Packs things into one tight wall around the first of them, from the middle out. Each can take one of a few sizes. `shape`
 * is how wide the wall should be for its height. Everything sits on a grid of `cell`, so edges line up, with half of one
 * between them. Places are from the middle of the wall. Yields along the way, so the work can be spread out.
 */
export function* pack(sizes: Size[][], shape: number, cell: number): Generator<void, Place[]> {
  const gap = cell / 2;
  const cells = sizes.map((options) =>
    options.map(({ w, h }) => ({ w: Math.ceil((w + gap) / cell), h: Math.ceil((h + gap) / cell) })),
  );
  const area = cells.reduce((sum, options) => sum + options[0].w * options[0].h, 0);
  // Room for a wall that comes out half empty.
  const rows = Math.ceil(Math.sqrt((area * 2) / shape)) + 20;
  const columns = Math.ceil(rows * shape) + 20;
  const [cx, cy] = [columns / 2, rows / 2];
  const taken = new Uint8Array(columns * rows);
  /** How many cells are taken above and to the left of each corner. */
  const sums = new Int32Array((columns + 1) * (rows + 1));
  const count = (x0: number, y0: number, x1: number, y1: number) => {
    const [l, t, r, b] = [Math.max(0, x0), Math.max(0, y0), Math.min(columns, x1), Math.min(rows, y1)];
    if (r <= l || b <= t) return 0;
    const wide = columns + 1;
    return sums[b * wide + r] - sums[t * wide + r] - sums[b * wide + l] + sums[t * wide + l];
  };
  const take = (x: number, y: number, w: number, h: number) => {
    for (let j = y; j < y + h; j++) taken.fill(1, j * columns + x, j * columns + x + w);
    for (let j = y; j < rows; j++) {
      let line = 0;
      for (let i = 0; i < columns; i++) {
        line += taken[j * columns + i];
        sums[(j + 1) * (columns + 1) + i + 1] = sums[j * (columns + 1) + i + 1] + line;
      }
    }
  };

  const placed: Place[] = Array(sizes.length);
  // The biggest go in first, and the small ones fill what's left between them.
  const order = cells.map((_, i) => i).sort((a, b) => (a && b ? cells[b][0].w * cells[b][0].h - cells[a][0].w * cells[a][0].h : a - b));
  for (const i of order) {
    let best = { score: Infinity, x: 0, y: 0, w: 0, h: 0 };
    for (const { w, h } of cells[i]) {
      if (i === 0) {
        best = { score: 0, x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w, h };
        break;
      }
      const around = 2 * (w + h);
      for (let y = 0; y + h <= rows; y++) {
        const tall = Math.max(Math.abs(y - cy), Math.abs(y + h - cy));
        for (let x = 0; x + w <= columns; x++) {
          const far = Math.max(tall, Math.max(Math.abs(x - cx), Math.abs(x + w - cx)) / shape);
          if (far - 9 >= best.score || count(x, y, x + w, y + h)) continue;
          // Snug between its neighbors beats close to the middle.
          const touching = count(x - 1, y, x + w + 1, y + h) + count(x, y - 1, x + w, y + h + 1);
          const score = far - (9 * touching) / around;
          if (score < best.score) best = { score, x, y, w, h };
        }
      }
    }
    take(best.x, best.y, best.w, best.h);
    placed[i] = best;
    yield;
  }

  // They grow into whatever little gaps are left beside them.
  const most = 4;
  for (const i of order.slice(1)) {
    const p = placed[i];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const strip = (n: number): [number, number, number, number] =>
        dx
          ? [dx > 0 ? p.x + p.w + n : p.x - 1 - n, p.y, dx > 0 ? p.x + p.w + n + 1 : p.x - n, p.y + p.h]
          : [p.x, dy > 0 ? p.y + p.h + n : p.y - 1 - n, p.x + p.w, dy > 0 ? p.y + p.h + n + 1 : p.y - n];
      let free = 0;
      while (free <= most && !count(...strip(free))) free++;
      if (!free || free > most) continue;
      if (dx) p.w += free;
      else p.h += free;
      if (dx < 0) p.x -= free;
      if (dy < 0) p.y -= free;
      take(p.x, p.y, p.w, p.h);
    }
    yield;
  }
  return placed.map(({ x, y, w, h }) => ({
    x: (x - cx) * cell + gap / 2,
    y: (y - cy) * cell + gap / 2,
    w: w * cell - gap,
    h: h * cell - gap,
  }));
}
