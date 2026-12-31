// What the page says about the real days, once they're counted.
import { decision as words } from "@/content/medevac";
import { from, to, weather } from "@/content/days";
import { flyAll, sums, type Wrong } from "./days";
import { costs, planIds, say, write, type PlanId } from "./plans";
import { percent } from "./realDays";

export const write1000 = (count: number) => count.toLocaleString("en-US");
export const print = words.days.print(write1000(weather.length), from.slice(0, 4), to.slice(0, 4));

/** The two numbers under each plan, as words. `read` is for a screen reader. */
export function numbersFor(wrong: Wrong, read = false) {
  const all = flyAll(wrong);
  return Object.fromEntries(
    planIds.map((id) => {
      const { days, inTime, helped } = sums(all[id]);
      const share = (part: number) => `${Math.round(percent(part, days))}%`;
      return [
        id,
        [
          { what: words.days.inTime, says: share(inTime) },
          wrong.call
            ? { what: words.days.ready, says: share(helped) }
            : { what: words.days.without, says: (read ? say : write)(costs(id).busy) },
        ],
      ];
    }),
  ) as Record<PlanId, { what: string; says: string }[]>;
}
/** All of it in one go, for a screen reader. */
export function spoken(wrong: Wrong, ids: readonly PlanId[] = planIds) {
  const numbers = numbersFor(wrong, true);
  return ids.map((id) => `${words.plans[id]}: ${numbers[id].map(({ what, says }) => `${says} ${what}`).join("; ")}.`).join(" ");
}
