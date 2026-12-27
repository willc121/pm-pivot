import { example } from "@/content/messages";
import { ADVANCE, fit, LIFT, ROW, split, symbol, type Fitted, type Letter, type Room } from "./letters";
import { BONE, SIGNAL, type View } from "./view";

/** Letters, not bytes. */
const LIMIT = 80;
/** How bright the example is while it waits. */
const FAINT = 0.27;

/**
 * The big line the visitor types. A clear textarea on top takes the typing, and the letters are drawn under it, so they
 * can scramble. `now` is in seconds.
 */
export function createTyping(message: HTMLTextAreaElement, family: string, still: boolean) {
  const ghost = split(example, family);
  let letters: Letter[] = [];
  let room: Room;
  let block: Fitted;
  /** The type's size right now. It eases into a new one. */
  let size = 0;
  /** How far it has come in, and how long it has been there. */
  let shown = 0;
  let age = 0;
  /** When a key was last pressed. The caret doesn't blink right after that. */
  let pressed = 0;

  function layOut(instant: boolean) {
    block = fit(letters.length ? letters : ghost, room);
    if (instant || !size) size = block.size;
    message.style.fontSize = `${block.size}px`;
    // Never shorter than its text, or it scrolls, and the caret ends up on the wrong line.
    message.style.height = `${Math.max(room.height, block.rows * block.size * ROW)}px`;
  }

  /** The row and column of a place in the textarea. */
  function caretAt(place: number) {
    let start = 0;
    for (const letter of letters) {
      if (start >= place) return letter;
      start += letter.c.length;
    }
    return letters.length ? block.end : { row: 0, column: 0 };
  }

  return {
    measure(next: Room) {
      room = next;
      layOut(true);
    },
    press(now: number) {
      pressed = now;
    },
    /** Takes in what's in the textarea. Returns whether that's as long as it can be. */
    input(now: number, composing = false) {
      const clean = message.value.replace(/\s/g, " ").replace(/^ +/, "");
      let next = split(clean, family);
      const full = next.length >= LIMIT;
      if (full) next = next.slice(0, LIMIT);
      const text = next.map(({ c }) => c).join("");
      if (text !== message.value && !composing) {
        const caret = message.selectionStart - Math.max(0, message.value.length - text.length);
        message.value = text;
        message.setSelectionRange(caret, caret);
      }
      // Letters that weren't there before arrive scrambled.
      const before = letters;
      let same = 0;
      while (same < next.length && before[same]?.c === next[same].c) same++;
      let tail = 0;
      while (tail < next.length - same && before[before.length - 1 - tail]?.c === next[next.length - 1 - tail].c) tail++;
      next.forEach((letter, i) => (letter.born = i < same || i >= next.length - tail ? 0 : now));
      letters = next;
      layOut(!before.length);
      return full;
    },
    /** What to send: the letters, how they're set, and how bright they are. Sent empty, it's the example. */
    take() {
      const sent = (letters.length ? letters : ghost).map((letter) => ({ ...letter }));
      while (sent[sent.length - 1].c === " ") sent.pop();
      return { letters: sent, block: fit(sent, room), from: letters.length ? 1 : FAINT * shown };
    },
    /** An empty line again. */
    clear(now: number) {
      message.value = "";
      letters = [];
      shown = age = 0;
      pressed = now;
    },
    /** Without motion, it's simply there. */
    finish() {
      shown = 1;
      size = block.size;
    },
    step(dt: number) {
      shown = Math.min(1, shown + dt / 0.5);
      age += dt;
      size += (block.size - size) * (1 - Math.exp(-dt / 0.05));
      if (Math.abs(block.size - size) < 0.05) size = block.size;
    },
    draw(g: CanvasRenderingContext2D, { dpr, edge, type }: View, now: number) {
      const em = size * dpr;
      const [cell, row] = [em * ADVANCE, em * ROW];
      const [left, top] = [edge * dpr, type.top * dpr];
      const x = (column: number) => left + column * cell;
      const y = (line: number) => top + line * row;
      g.font = `${em}px ${family}`;
      g.fillStyle = BONE;
      if (letters.length) {
        const [from, to] = [message.selectionStart, message.selectionEnd];
        let start = 0;
        for (const letter of letters) {
          if (start >= from && start < to) {
            g.fillStyle = "rgb(244 112 47 / 0.4)";
            g.fillRect(x(letter.column), y(letter.row) + row * 0.06, letter.wide * cell, row * 0.88);
            g.fillStyle = BONE;
          }
          start += letter.c.length;
          const fresh = !still && letter.born && now - letter.born < 0.13 && letter.c !== " ";
          g.fillText(fresh ? symbol() : letter.c, x(letter.column), y(letter.row) + em * LIFT);
        }
      } else {
        // Every few seconds the example flickers the way it will when it's sent.
        const beat = (now - pressed) % 5.2;
        g.globalAlpha = FAINT * shown;
        ghost.forEach((letter, i) => {
          const order = i / ghost.length;
          const flickers = !still && ((beat > 4.2 + order * 0.3 && beat < 4.42 + order * 0.62) || age < 0.35 + order * 0.6);
          g.fillText(flickers ? symbol() : letter.c, x(letter.column), y(letter.row) + em * LIFT);
        });
      }
      const focused = document.activeElement === message;
      if (shown > 0.5 && (still || !focused || (now - pressed) % 1.1 < 0.62)) {
        const caret = caretAt(message.selectionEnd);
        g.fillStyle = SIGNAL;
        g.globalAlpha = focused ? 1 : 0.55;
        const width = Math.max(2 * dpr, cell * 0.085);
        g.fillRect(x(caret.column) - width * (caret.column ? 0.5 : 0), y(caret.row) + row * 0.1, width, row * 0.8);
      }
      g.globalAlpha = 1;
    },
  };
}
