import { decision as words } from "@/content/medevac";
import { z } from "./mission";
import { placeIds, plotPlan } from "./planPlot";
import { pass, places, type PlanId } from "./plans";
import { ARROW, type Point } from "./plot";
import { FRAME, stillViews } from "./StepMap";
import { projection, toScreen } from "./terrain/camera";

/** The time that shows best what each plan does. */
const moments: Record<PlanId, number> = { wait: z("1415"), there: z("1330"), halfway: z("1245") };

/** One moment of a plan as a still, for reduced motion and browsers that can't draw the live map. */
export default function StillPlan({ plan }: { plan: PlanId }) {
  const view = projection(stillViews.far, FRAME);
  // The picture gets smaller on a phone, and the aircraft don't, so they need more room between them.
  const p = plotPlan(plan, moments[plan], (at) => toScreen(view, at), 28);
  const place = ({ x, y }: Point) => ({ left: `${(x / FRAME.width) * 100}%`, top: `${(y / FRAME.height) * 100}%` });
  const names = placeIds.filter((id) => id !== "pickup");
  const who = (["plane", "pair", "second"] as const).filter((name) => p.here[name]);
  return (
    <div className="step-map map decide-still" aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- only loads in the static version */}
      <img src="/terrain/still-far.avif" alt="" loading="lazy" width={1200} height={750} />
      <svg viewBox={`0 0 ${FRAME.width} ${FRAME.height}`} preserveAspectRatio="none">
        <path className="plan" d={p.planned} />
        <path className="trail" d={p.flown} />
      </svg>
      {names.map((id) => (
        <i key={id} className="node" style={place(p.site[id])} />
      ))}
      {who.flatMap((name) =>
        p.craft[name].map((c, i) => (
          <svg
            key={name + i}
            className="craft"
            viewBox="-12 -12 24 24"
            style={{ ...place(c), transform: `rotate(${((c.angle * 180) / Math.PI).toFixed(1)}deg)` }}
          >
            <path d={ARROW} />
          </svg>
        )),
      )}
      <i className="patient" style={place(p.patient)} />
      {names.map((id) => (
        <b key={id} className="tag tag-site" data-place={id} style={place(p.site[id])}>
          <span>
            {places[id].name}
            {id === "mazar" && <small>{words.map.fuel}</small>}
          </span>
        </b>
      ))}
      <b className="tag" data-pass style={place(toScreen(view, pass[2]))}>
        <span>
          <small>{words.map.pass}</small>
        </span>
      </b>
    </div>
  );
}
