import list from "./said.json" with { type: "json" };

/** Something he really said at work. */
export type Said = {
  said: string;
  on: string;
  in: string;
  promise?: {
    /** What it meant, the day his second tool found it, and how many to-dos it became. */
    means: string;
    caught: string;
    todos: number;
  };
};
/**
 * Checked word for word against the originals. Typos are his, and an ellipsis marks where a name or a detail came out, so
 * nothing in said.json gets reworded, fixed or finished.
 */
export const said: Said[] = list;
/** Which of them are promises, first to last. */
export const promises = said.flatMap(({ promise }, i) => (promise ? [i] : []));

/** What the second tool suggested in the seven weeks these were counted, November 6 to December 23, 2026, and what he did. */
export const results = {
  addedToList: 48,
  finishedButNotCheckedOff: 27,
  whenSure: { yes: 70, of: 75 },
  whenNotSure: { yes: 5, of: 35 },
};
