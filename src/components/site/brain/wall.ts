/** Room between two messages, and the height of a line, in their own type size. */
type Type = { gapX: number; gapY: number; line: number };

/** Fills one line after another at a size of type, or returns null if they don't all fit. */
function fill(wide: number[], size: number, room: number, tall: number, { gapX, gapY, line }: Type) {
  const left = wide.map((_, i) => i);
  const lines: number[][] = [];
  let height = 0;
  while (left.length) {
    const first = left.shift()!;
    const row = [first];
    // Letters come out a hair wider at some sizes.
    let rest = (room * 0.992) / size - wide[first];
    while (rest > gapX) {
      const fits = left.filter((i) => wide[i] + gapX <= rest);
      if (!fits.length) break;
      const next = fits.reduce((best, i) => (wide[i] > wide[best] ? i : best));
      left.splice(left.indexOf(next), 1);
      row.push(next);
      rest -= wide[next] + gapX;
    }
    lines.push(row);
    // One that's longer than the wall is wide takes more than one line.
    height += (Math.ceil((wide[first] * size * 1.04) / room) * line + gapY) * size;
    if (height - gapY * size > tall) return null;
  }
  return lines;
}

/**
 * Finds the biggest type that fits all of the messages on the wall at once, up to the most the stylesheet allows. Which one
 * comes after which doesn't matter, so each line takes whatever fills it best. Returns the size, and where each message comes,
 * counted from the first line.
 */
export function fitWall(wall: HTMLElement, items: HTMLElement[]) {
  const [room, tall] = [wall.clientWidth, wall.clientHeight];
  wall.style.setProperty("--type", "60px");
  const most = parseFloat(getComputedStyle(wall).fontSize);
  // Always measured at the same size, so it comes out the same every time.
  wall.style.setProperty("--type", "40px");
  wall.dataset.loose = "";
  const style = getComputedStyle(wall);
  const [gapY, gapX, line] = [style.rowGap, style.columnGap, style.lineHeight].map((length) => parseFloat(length) / 40);
  const wide = items.map((el) => el.getBoundingClientRect().width / 40);
  delete wall.dataset.loose;

  let [low, high] = [10, most];
  for (let i = 0; i < 12; i++) {
    const size = (low + high) / 2;
    if (fill(wide, size, room, tall, { gapX, gapY, line })) low = size;
    else high = size;
  }
  const order = (fill(wide, low, room, tall, { gapX, gapY, line }) ?? [items.map((_, i) => i)]).flat();
  if (order.some((i, n) => wall.children[n] !== items[i])) wall.append(...order.map((i) => items[i]));
  const last = items[order.at(-1)!];
  let size = low;
  do wall.style.setProperty("--type", `${(size *= 0.996).toFixed(2)}px`);
  while (size > 9 && last.offsetTop + last.offsetHeight > tall + 1);
  return { size, turn: items.map((_, i) => order.indexOf(i)) };
}
