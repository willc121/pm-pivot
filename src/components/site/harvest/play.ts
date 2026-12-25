import { createReceiver, sealOlder, sealSafe, tryToOpen, type Saved } from "./crypto";
import { split, type Fitted, type Letter } from "./letters";
import { random } from "./math";
import type { Point, View } from "./view";
import { layOut, type Wall } from "./wall";

/**
 * What someone saved, and the X25519 private keys a quantum computer would have to work out to read it. In every pair here,
 * older encryption comes first and quantum-safe second.
 */
type Loot = { saved: Saved[]; keys: Uint8Array[] };

/** One go, from Send to playing again. */
export type Play = {
  /** The year a quantum computer can do it, this time. */
  breaks: number;
  letters: Letter[];
  block: Fitted;
  /** How bright the letters were when they were sent. */
  from: number;
  mine: Loot;
  theirs?: Loot & { places: Uint8Array[] };
  /** How much bigger than the wall's letters the message ends up, and where. */
  grow: number;
  spots: Point[];
  /** Half the space around it, in letters. */
  hole: Point;
};

const seals = [sealOlder, sealSafe];
const decoder = new TextDecoder();
/** Nobody knows the real one. */
const pickYear = () => 2030 + random(11);

/** Encrypts the visitor's message, once each way. */
export function createPlay(sent: Pick<Play, "letters" | "block" | "from">): Play {
  const bytes = new TextEncoder().encode(sent.letters.map(({ c }) => c).join(""));
  const to = seals.map(createReceiver);
  return {
    ...sent,
    breaks: pickYear(),
    mine: { saved: seals.map((seal, side) => seal(bytes, to[side].public)), keys: to.map(({ x25519 }) => x25519) },
    grow: 1,
    spots: [],
    hole: [0, 0],
  };
}

/**
 * Everyone else's messages. They're made up, but they're encrypted for real, once for each side. `tight` is half the space
 * the visitor's message needs in the wide shot. Yields along the way, so the work can be spread out.
 */
export function* saveEveryoneElse(play: Play, tight: Point, view: View, wall: Wall): Generator<void, void> {
  const { w, cell, stacked, edge: margin } = view;
  const [x] = play.spots[0];
  const inner = Math.ceil(w / 4 / cell) - 3;
  const size = ([x, y]: Point) => ({ x, y });
  const to = seals.map(createReceiver);
  const theirs: NonNullable<Play["theirs"]> = { saved: [], keys: to.map(({ x25519 }) => x25519), places: [] };
  for (const [side, seal] of seals.entries()) {
    const across = { left: -Math.round((x - margin) / cell), right: Math.floor((w - margin + 2 - x) / cell) };
    const edge = stacked ? across : side ? { left: -inner } : { right: inner };
    const { letters, place } = yield* layOut({ hole: size(play.hole), tight: size(tight), edge });
    yield;
    theirs.saved[side] = seal(letters, to[side].public);
    yield;
    theirs.places[side] = place;
    yield* wall.save(side, theirs.saved[side].sealed, place);
    yield;
  }
  play.theirs = theirs;
}

/**
 * The year came. Every saved copy goes to the pretend quantum computer, with the key it would have worked out. Returns the
 * visitor's message from each side, one letter at a time, or null where it didn't open.
 */
export function attempt({ mine, theirs }: Play, wall: Wall | null, family: string) {
  return seals.map((_, side) => {
    const letters = theirs && tryToOpen(theirs.saved[side], theirs.keys[side]);
    if (letters) wall?.open(side, letters);
    const message = tryToOpen(mine.saved[side], mine.keys[side]);
    return message && split(decoder.decode(message), family).map(({ c }) => c);
  });
}
