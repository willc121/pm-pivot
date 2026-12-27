import { write } from "./away";

/** How wide each character is in Special Gothic, in ems. The zeros are twice as wide as the ones. */
const WIDTHS: Record<string, number> = {
  0: 0.654,
  1: 0.325,
  2: 0.55,
  3: 0.577,
  4: 0.614,
  5: 0.57,
  6: 0.604,
  7: 0.497,
  8: 0.588,
  9: 0.592,
  ",": 0.187,
};
/** How much closer together the big number is set. Matches `.far-number`. */
const TIGHT = 0.055;

/** How wide a number comes out, in ems, so the biggest one that fits can be worked out before it's drawn. */
export const widthOf = (amount: number) => [...write(amount)].reduce((wide, character) => wide + WIDTHS[character] - TIGHT, 0);
