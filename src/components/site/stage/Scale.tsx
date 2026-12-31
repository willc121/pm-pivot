import { decision as words } from "@/content/medevac";
import { limits } from "./days";
import { across, SCALE } from "./piles";
import { costs, write, type PlanId } from "./plans";

const at = (minutes: number) => ({ left: `${(100 * across(minutes)).toFixed(3)}%` });

/** What's under a pile: how long the plan takes if all goes well, the line where the patient's time is up, and where the scale ends. */
export default function Scale({ plan }: { plan: PlanId }) {
  const planned = costs(plan).hospital;
  return (
    <>
      <i className="decide-limit" style={at(limits.patient)} />
      <p className="decide-scale">
        <span style={at(planned)}>{write(planned).replace(" min", "")}</span>
        <span style={at(limits.patient)}>
          {limits.patient / 60} h {words.days.limit}
        </span>
        <span style={at(SCALE.to)}>{SCALE.to / 60} h</span>
      </p>
    </>
  );
}
