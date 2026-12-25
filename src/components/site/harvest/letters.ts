import { random } from "./math";

/** Letters are 0.6 em wide in IBM Plex Mono, and rows are 1.35 em tall. */
export const ADVANCE = 0.6;
export const ROW = 1.35;
export const ASPECT = ROW / ADVANCE;
/** From the top of a row to its baseline, in ems. */
export const LIFT = (ROW - 1.3) / 2 + 1.025;
/** The site's links flicker through these: ../ScrambleLink.tsx */
export const SYMBOLS = "!<>-_\\/[]{}=+*^?#________";
/** Encrypted bytes shown as text: six bits of each byte pick one of these 64. */
export const CIPHER = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789+/=<>*#?";
export const cipherChar = (byte: number) => CIPHER[byte & 63];

export const symbol = () => SYMBOLS[random(SYMBOLS.length)];

/** What a reader would call a letter. `byte` is where it starts once it's encoded, and `wide` is how many columns it takes. */
export type Letter = { c: string; byte: number; wide: number; row: number; column: number; born?: number };
export type Block = { rows: number; columns: number; end: { row: number; column: number } };
/** `size` is the type size it's set in. */
export type Fitted = Block & { size: number };

let ruler: CanvasRenderingContext2D | null = null;

/** Splits text into letters. Emoji and wide scripts take up two columns. */
export function split(text: string, family: string): Letter[] {
  ruler ??= document.createElement("canvas").getContext("2d")!;
  ruler.font = `100px ${family}`;
  const encoder = new TextEncoder();
  const parts = "Segmenter" in Intl ? Array.from(new Intl.Segmenter().segment(text), (s) => s.segment) : [...text];
  let byte = 0;
  return parts.map((c) => {
    const letter = { c, byte, wide: ruler!.measureText(c).width > ADVANCE * 125 ? 2 : 1, row: 0, column: 0 };
    byte += encoder.encode(c).length;
    return letter;
  });
}

/** Wraps at spaces, or inside a word that's longer than a row. Gives every letter a row and a column. */
export function wrap(letters: Letter[], columns: number): Block {
  let [row, column, word] = [0, 0, 0];
  letters.forEach((letter, i) => {
    if (letter.c === " ") {
      Object.assign(letter, { row, column });
      column += 1;
      word = i + 1;
      return;
    }
    if (column + letter.wide > columns && column > 0) {
      const start = letters[word]?.column ?? 0;
      row++;
      column = 0;
      if (word < i && start > 0) {
        for (let j = word; j < i; j++) {
          Object.assign(letters[j], { row, column });
          column += letters[j].wide;
        }
      } else word = i;
    }
    Object.assign(letter, { row, column });
    column += letter.wide;
  });
  const widest = Math.max(1, ...letters.map(({ c, column, wide }) => (c === " " ? 0 : column + wide)));
  return { rows: row + 1, columns: widest, end: { row, column } };
}

export type Room = { width: number; height: number; largest: number; smallest: number };

/** The largest type that fits. */
export function fit(letters: Letter[], { width, height, largest, smallest }: Room): Fitted {
  for (let size = largest; ; size *= 0.96) {
    const block = wrap(letters, Math.max(4, Math.floor(width / (size * ADVANCE))));
    if (block.rows * size * ROW <= height || size <= smallest) return { ...block, size };
  }
}

/** The character standing in for a letter: its own encrypted byte. With `shift`, another byte of the same message. */
export const scrambled = (sealed: Uint8Array, byte: number, shift = 0) => cipherChar(sealed[(byte + shift) % sealed.length]);
