// What the page says about the real days, once they're counted.
import { decision } from "@/content/medevac";
import { from, to } from "@/content/days";
import { clamp } from "../frame";
import { bestOf, delayIds, flyAll, none, sliders, sumsOf, type Delays } from "./days";
import { planIds, say, type PlanId } from "./plans";

const words = decision.days;
export const write1000 = (count: number) => count.toLocaleString("en-US");
export const print = words.print(from.slice(0, 4), to.slice(0, 4));
/** It's only 100% if it's every day, and only 0% if it's none. */
export const percent = (part: number, whole: number) => {
  const share = Math.round((100 * part) / whole);
  return `${part === whole ? 100 : part ? clamp(share, 1, 99) : 0}%`;
};

/** How long a delay is, like "1 h 30". */
const hours = (minutes: number) => {
  const [h, m] = [Math.floor(minutes / 60), minutes % 60];
  return h ? `${h} h${m ? ` ${String(m).padStart(2, "0")}` : ""}` : `${m} min`;
};
/**
 * The last place the first slider can stop where waiting is still the best plan. After that it never is. It's the same wherever the
 * other two are, and a test makes sure of that.
 */
export const turnsAt = (() => {
  let repair = 0;
  while (bestOf(sumsOf(flyAll({ ...none, repair: repair + sliders.repair.step }))) === "wait") repair += sliders.repair.step;
  return repair;
})();

/** What a slider says, and what a screen reader says for it. */
export const upTo = (minutes: number) => (minutes ? words.upTo(words.more(hours(minutes))[0]) : words.none);
export const aloud = (minutes: number) => (minutes ? words.upTo(words.more(say(minutes))[1]) : words.none);
/** Where the best plan changes, in a sentence, and the same for a screen reader. */
export const turns = words.turns(words.more(hours(turnsAt))[0]);
export const turnsAloud = words.turns(words.more(say(turnsAt))[1]);

const inWords = (list: (string | number)[][], part: number) => list.find(([least]) => part >= (least as number))![1] as string;
/** What the heading says about these delays. Without any there's only the question. */
export function answerTo(delays: Delays) {
  if (delayIds.every((id) => !delays[id])) return null;
  const all = sumsOf(flyAll(delays));
  const { wait, halfway } = all;
  const works = inWords(words.works, wait.inTime / wait.days);
  return bestOf(all) === "wait" ? words.waiting(works) : words.halfway(works, inWords(words.leaves, 1 - halfway.helped / halfway.days));
}
/** Longer than any answer, so there's always room for them. A test tries them all. */
export const longestAnswer = words.halfway("more than four days in five", "usually");
/** What the page says about these delays: the answer, and whether the first handle is past the mark. */
export const saysFor = (delays: Delays) => ({ answer: answerTo(delays), past: delays.repair > turnsAt });
export type Says = ReturnType<typeof saysFor>;

/** The two numbers under each plan, as words. */
export function numbersFor(delays: Delays) {
  const all = sumsOf(flyAll(delays));
  return Object.fromEntries(
    planIds.map((id) => {
      const { days, inTime, helped } = all[id];
      return [
        id,
        [
          { what: words.inTime, says: percent(inTime, days) },
          { what: words.ready, says: percent(helped, days) },
        ],
      ];
    }),
  ) as Record<PlanId, { what: string; says: string }[]>;
}
/** All of it in one go, for a screen reader. */
export function spoken(delays: Delays, ids: readonly PlanId[] = planIds) {
  const numbers = numbersFor(delays);
  return ids.map((id) => `${decision.plans[id]}: ${numbers[id].map(({ what, says }) => `${says} ${what}`).join("; ")}.`).join(" ");
}
