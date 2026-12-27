type Spot = [x: number, y: number];
type Shot = {
  /** What its files in public/about start with. The number after that is how many pixels wide each one is. */
  file: string;
  widths: number[];
  /** Its width over its height. */
  ratio: number;
  /** For anyone who can't see it. */
  alt: string;
  /** What stays in view while it's a narrow column, or a short row on a screen that's taller than it's wide. In percent. */
  column: Spot;
  row: Spot;
  /** Another crop for phones, which only need a small one. */
  phone?: { file: string; row: Spot };
};

/** The photos in About, in order. The first one starts out open. To drop one, take it out of this list and delete its files. */
export const shots: Shot[] = [
  {
    file: "cockpit",
    widths: [1280, 2200, 3840],
    ratio: 4 / 3,
    alt: "A pilot in a flight helmet and dark visor looks out of a helicopter’s cockpit at a line of snowy mountains.",
    column: [8, 50],
    row: [6, 62],
  },
  {
    file: "flag",
    widths: [1280, 2200, 3840],
    ratio: 3 / 2,
    alt: "Will, in uniform, smiles beside a MEDEVAC Black Hawk. One hand makes a hang loose sign, and the other holds a Virginia Tech flag.",
    column: [46.5, 50],
    row: [50, 55],
  },
  {
    file: "air",
    widths: [1280, 2200, 3840],
    ratio: 3 / 2,
    alt: "A MEDEVAC Black Hawk with a red cross on its side flies over bare, wrinkled hills.",
    column: [48, 50],
    row: [46, 58],
  },
  {
    file: "tall",
    widths: [1000, 1700, 2600],
    ratio: 3 / 4,
    alt: "A pilot whose helmet, visor and mask hide their whole face sits in a helicopter’s cockpit, with an Old Ironsides patch on one sleeve.",
    column: [22, 40],
    row: [50, 68],
  },
  {
    file: "hangar",
    widths: [1280, 2200, 3840],
    ratio: 4 / 3,
    alt: "A hangar with a huge American flag, a basketball hoop, and a sign that says Dustoff, Afghanistan.",
    column: [52, 50],
    row: [50, 50],
  },
  {
    file: "dust-wide",
    widths: [1600, 2880, 3840],
    ratio: 1.6,
    alt: "A Black Hawk, small in a wide empty plain, kicks up a long cloud of dust.",
    column: [61, 50],
    row: [50, 36],
    phone: { file: "dust-1280", row: [50, 47] },
  },
];

/** The photo behind the distance: that same Black Hawk, for wide screens and for tall ones. */
export const plain = {
  wide: { file: "dust-wide", widths: [1600, 2880, 3840], ratio: 1.6 },
  tall: { file: "dust-tall", widths: [780, 1170, 1386], ratio: 0.462 },
};

/** For `srcset`: every size of a photo, and how wide each one is. */
export const sizesOf = ({ file, widths }: { file: string; widths: number[] }) =>
  widths.map((width) => `/about/${file}-${width}.avif ${width}w`).join(", ");
