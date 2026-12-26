/** A note with a title to show, how big that is, and which side of its dot it's on. */
export type Name = { el: HTMLElement; dot: number; side: number; wide: number; tall: number };
export type Box = [left: number, top: number, right: number, bottom: number];
/** Where a dot is on the screen, and how big. */
type Spot = [x: number, y: number, radius: number];

export const meet = (a: Box, b: Box, apart = 0) => a[0] < b[2] + apart && a[2] > b[0] - apart && a[1] < b[3] && a[3] > b[1];

/** Every place a title can go around its dot, best first. */
export function sidesOf({ wide, tall }: Name, [x, y, r]: Spot): Box[] {
  const [right, left, above, below, middle] = [x + r + 5, x - r - 5 - wide, y - r - 3 - tall, y + r + 3, y - tall / 2];
  const corners = [
    [right, middle],
    [left, middle],
    [right - 4, below - 4],
    [right - 4, above + 4],
    [left + 4, below - 4],
    [left + 4, above + 4],
    [x - wide / 2, below],
    [x - wide / 2, above],
  ];
  return corners.map(([left, top]) => [left, top, left + wide, top + tall]);
}

/**
 * Gives each title the first side of its dot where it's in nobody's way. If there's none, one of the others may have to move
 * over. The ones that still don't fit are left out until someone zooms in. `controls` are the buttons on the screen.
 */
export function placeNames(names: Name[], spotOf: (dot: number) => Spot, width: number, controls: Box[]) {
  const taken = new Map<Name, Box>();
  const onScreen = ([left, , right]: Box) => left > 6 && right < width - 6;
  const inWay = (box: Box, but?: Name) => [...taken].filter(([name, other]) => name !== but && meet(box, other, 4)).map(([name]) => name);
  const clear = (box: Box) => onScreen(box) && !controls.some((control) => meet(box, control, 4));

  for (const name of names) {
    const boxes = sidesOf(name, spotOf(name.dot));
    // It stays on the side it's on, if it can.
    const sides = [name.side, ...boxes.keys()].filter((side) => clear(boxes[side]));
    const put = (side: number) => {
      name.side = side;
      taken.set(name, boxes[side]);
    };
    const free = sides.find((side) => !inWay(boxes[side]).length);
    if (free !== undefined) {
      put(free);
      continue;
    }
    for (const side of sides) {
      const [other, ...more] = inWay(boxes[side]);
      if (more.length) continue;
      const before = taken.get(other)!;
      taken.set(name, boxes[side]);
      const others = sidesOf(other, spotOf(other.dot));
      const next = others.findIndex((box) => clear(box) && !inWay(box, other).length);
      if (next >= 0) {
        other.side = next;
        taken.set(other, others[next]);
        put(side);
        break;
      }
      taken.delete(name);
      taken.set(other, before);
    }
  }
  return taken;
}
