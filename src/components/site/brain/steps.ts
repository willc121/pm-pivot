/**
 * The story, one flick at a time, in screens of scrolling. Each step's words take over at `at`, everything has arrived by
 * `drawn`, and it starts turning into the next one at `leaves`. Getting there from the one before takes that many seconds.
 */
export const steps = [
  { name: "lead", at: 0, drawn: 0, leaves: 0.06, takes: 0 },
  { name: "wall", at: 0.5, drawn: 1, leaves: 1.3, takes: 1.7 },
  { name: "result", at: 1.5, drawn: 1.6, leaves: 1.9, takes: 0.9 },
  { name: "web", at: 2.35, drawn: 3.1, leaves: 3.4, takes: 3 },
  { name: "question", at: 3.6, drawn: 3.75, leaves: 4.05, takes: 1 },
  { name: "wrong", at: 4.25, drawn: 4.55, leaves: 4.85, takes: 1.3 },
  { name: "tool", at: 5.1, drawn: 5.5, leaves: 5.8, takes: 1.6 },
  { name: "promises", at: 6.05, drawn: 6.7, leaves: 7, takes: 2 },
  { name: "learned", at: 7.3, drawn: 7.9, leaves: 8.2, takes: 1.9 },
  { name: "explore", at: 8.5, drawn: 8.9, leaves: 9.2, takes: 1.7 },
] as const;
export type Step = (typeof steps)[number]["name"];
export const stepAt = (s: number) => Math.max(0, steps.findLastIndex(({ at }) => s >= at));
export const step = (name: Step) => steps.find((one) => one.name === name)!;

/** What happens on the way from one step to the next. */
export const scenes = {
  /** The camera goes into the web, and the messages come up out of the dark. */
  dive: { from: step("lead").leaves, to: 0.66 },
  messages: { from: 0.42, to: step("wall").drawn },
  /** The ones they found stay lit. */
  hush: { from: step("wall").leaves + 0.04, to: step("result").drawn },
  /** Each message shrinks into its dot, and the dot flies to the note for its day. */
  shrink: { from: step("result").leaves, to: 2.22 },
  fly: { from: 2.12, to: 2.92 },
  /** Everything else that got saved comes in at the same time. */
  gather: { from: 2.04, to: step("web").drawn },
  /** The web steps back, then goes dark. */
  back: { from: step("question").leaves, to: step("wrong").drawn },
  dark: { from: step("wrong").leaves, to: 5.25 },
  /**
   * The notes for the days he said all that light up one after another, and then the promises among them. He said all of it
   * later than August, so none of it can light up while the words are still about August.
   */
  read: { from: step("promises").at, to: 6.35 },
  lights: { from: 6.35, to: step("promises").drawn },
  /** The lights go, and the dots line up to be counted. */
  count: { from: step("promises").leaves + 0.02, to: step("learned").drawn },
  /** The color comes back. */
  whole: { from: step("learned").leaves, to: step("explore").drawn },
} as const;
