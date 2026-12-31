import type { ReactNode } from "react";
import { decision as words } from "@/content/medevac";
import { flyAll, helped, isLate, limits, type Answer, type Trip, type Wrong } from "./days";
import { print } from "./dayWords";
import { across, blockOf, SCALE, stack } from "./piles";
import { planIds } from "./plans";
import Scale from "./Scale";

/** How many dots fit across the scale and on top of each other. */
const [COLUMNS, ROWS] = [176, 44];
/** How many fit across the block of the next person's days. */
const WIDE = 80;

/** Each column of dots is one dashed line, so 1,000 dots don't take 1,000 shapes. */
const lines = (columns: Map<number, number>, bottom: number) =>
  [...columns].map(([x, count]) => `M${(x + 0.4).toFixed(2)} ${bottom}v-${count}`).join("");
const count = (all: Iterable<number>) => {
  const counts = new Map<number, number>();
  for (const x of all) counts.set(x, (counts.get(x) ?? 0) + 1);
  return counts;
};

/** A plan's days by how long the patient took. */
function Pile({ trips }: { trips: Trip[] }) {
  const { column } = stack(
    trips.map(({ takes }) => takes),
    (SCALE.to - SCALE.from) / COLUMNS,
    ROWS,
  );
  const limit = across(limits.patient) * COLUMNS;
  const [made, late] = [false, true].map((late) => lines(count([...column].filter((_, day) => isLate(trips[day]) === late).map((c) => limit + c)), ROWS));
  return (
    <svg className="still-dots" viewBox={`0 0 ${COLUMNS} ${ROWS}`}>
      <path d={made} />
      <path className="late" d={late} />
    </svg>
  );
}
/** The next person's days. The ones they get a helicopter in time come first. */
function Block({ trips }: { trips: Trip[] }) {
  const { columns, rows } = blockOf(trips.length, WIDE, 1);
  const first = trips.filter((trip, day) => helped(day, trip)).length;
  const at = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => Math.floor((from + i) / rows));
  // The column where they meet has the late ones at the bottom.
  const split = rows - (first % rows);
  return (
    <svg className="still-dots still-block" viewBox={`0 0 ${columns} ${rows}`} aria-hidden="true">
      <path className="late" d={lines(count(at(first, trips.length)), rows)} />
      <path d={lines(count(at(0, first - (first % rows))), rows) + (first % rows ? `M${Math.floor(first / rows) + 0.4} ${rows - split}v-${rows - split}` : "")} />
    </svg>
  );
}

/** The third stop without motion or scripts. The switches still work if there are scripts. */
export default function StillDays({
  wrong,
  answer,
  numbers,
  children,
}: {
  wrong: Wrong;
  answer: Answer | null;
  numbers: Record<(typeof planIds)[number], { what: string; says: string }[]>;
  /** The switches. */
  children: ReactNode;
}) {
  const all = flyAll(wrong);
  return (
    <div className="decide-real">
      <h2 id="decide-real">{words.days.ask}</h2>
      {children}
      <p className="decide-tell">{answer && words.days.answers[answer]}</p>
      <div className="decide-plans">
        {planIds.map((id) => (
          <div key={id} className="decide-plan">
            <p className="decide-pick">{words.plans[id]}</p>
            <div className="decide-costs">
              <dl>
                {numbers[id].map(({ what, says }, i) => (
                  <div key={what}>
                    <dt>
                      {what}
                      {i === 1 && wrong.call && <Block trips={all[id]} />}
                    </dt>
                    <dd>{says}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="decide-pile" aria-hidden="true">
              <Pile trips={all[id]} />
              <Scale plan={id} />
            </div>
          </div>
        ))}
      </div>
      <p className="decide-rest">{print}</p>
      <p className="decide-note caption">
        {words.note}
        {words.days.note}
      </p>
    </div>
  );
}
