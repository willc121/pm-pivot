import { example, threads } from "@/content/messages";
import { createReceiver, sealOlder, sealSafe } from "./crypto";
import { cipherChar } from "./letters";

/** The same messages three times: in the clear, and encrypted each way. The first is the example. */
export type Sealed = { lines: string[]; older: string[]; safe: string[] };

/**
 * What the homepage's picture is made of. The messages really are encrypted, but while the site is built, so the homepage
 * doesn't load any of that code.
 */
export function sealPicture(): Sealed {
  const encoder = new TextEncoder();
  const lines = [example, ...threads.flat()];
  const hide = (seal: typeof sealOlder) => {
    const { sealed } = seal(encoder.encode(lines.join("")), createReceiver().public);
    let byte = 0;
    const next = (c: string) => {
      const shown = cipherChar(sealed[byte]);
      byte += encoder.encode(c).length;
      return shown;
    };
    return lines.map((line) => Array.from(line, next).join(""));
  };
  return { lines, older: hide(sealOlder), safe: hide(sealSafe) };
}
