/** What src/content/web.json holds. Dots are [x, y, radius, color], and links are pairs of dots. */
export type WebFile = {
  colors: string[];
  dots: number[][];
  links: number[][];
  /** The few notes with a title to show, and the date of each daily note. Both are by dot. */
  names: Record<string, string>;
  days: Record<string, string>;
};
export type Color = [r: number, g: number, b: number];
export type Web = ReturnType<typeof readWeb>;

const inWords = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
export const dateInWords = (day: string) => inWords.format(new Date(`${day}T00:00Z`));

/** Works out who's next to whom, once, so nothing has to look for it later. */
export function readWeb({ colors, dots, links, names, days }: WebFile) {
  const count = dots.length;
  const palette = colors.map((hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255) as Color);
  const beside: number[][] = dots.map(() => []);
  for (const [a, b] of links) {
    beside[a].push(b);
    beside[b].push(a);
  }
  const dayOf = new Map(Object.entries(days).map(([dot, day]) => [day, Number(dot)]));
  return {
    count,
    links,
    beside,
    x: Float32Array.from(dots, ([x]) => x),
    y: Float32Array.from(dots, ([, y]) => y),
    radius: Float32Array.from(dots, ([, , radius]) => radius),
    color: dots.map(([, , , color]) => palette[color]),
    names: Object.entries(names).map(([dot, name]) => ({ dot: Number(dot), name })),
    /** The daily note for a date. */
    on: (day: string) => dayOf.get(day)!,
    /** What it says when someone points at a dot. */
    tell(dot: number) {
      const others = beside[dot].length;
      return {
        title: names[dot] ?? (days[dot] ? `My notes from ${dateInWords(days[dot])}` : "A note I can’t show"),
        links: `Links to ${others || "no"} ${others === 1 ? "other" : "others"}`,
      };
    },
  };
}
