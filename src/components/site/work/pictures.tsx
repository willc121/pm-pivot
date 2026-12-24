import type { ComponentType, CSSProperties } from "react";
import { times } from "../stage/mission";
import StepMap from "../stage/StepMap";
import { DAYS, kinds, LENGTH, years } from "./activities";

/** The live terrain shows through here. The still version draws its own map. */
function Terrain() {
  return (
    <div className="picture terrain-picture">
      <div className="map-window" data-map-window>
        <StepMap now={times.overview} far />
      </div>
      <p className="picture-note caption">Simulated exercise</p>
    </div>
  );
}

const key = ["Runs", "Trail runs", "Rides", "Everything else"].map((name) => kinds.find((kind) => kind.name === name)!);

function Activities() {
  return (
    <div className="picture activities">
      <div className="activities-key caption">
        <ul>
          {key.map((kind) => (
            <li key={kind.name}>
              <i style={{ background: kind.color }} />
              {kind.name}
            </li>
          ))}
        </ul>
        <p>1,882 activities, Feb 2016 to Dec 2025. The longer the line, the longer it took.</p>
      </div>
      <div className="activities-plot" aria-hidden="true">
        <svg viewBox={`0 ${-LENGTH} ${DAYS} ${LENGTH}`} preserveAspectRatio="none">
          {years.map((year, i) => (
            <g key={year.year} style={{ "--i": i } as CSSProperties}>
              {year.paths.map((d, kind) => d && <path key={kind} d={d} stroke={kinds[kind].color} />)}
            </g>
          ))}
        </svg>
        {years.map((year) => (
          <span key={year.year} className="caption" style={{ "--at": year.day / DAYS } as CSSProperties}>
            {year.year}
          </span>
        ))}
      </div>
    </div>
  );
}

function HotDog() {
  return (
    <div className="picture hotdog">
      {/* eslint-disable-next-line @next/next/no-img-element -- already sized, and next/image adds nothing here */}
      <img
        src="/work/hotdog.avif"
        srcSet="/work/hotdog-m.avif 1100w, /work/hotdog.avif 2000w"
        sizes="(max-width: 860px) 120vw, 72vw"
        width={2000}
        height={888}
        alt="A hot dog with mustard, lit from above against black."
        loading="lazy"
      />
      <p className="picture-note caption">Photo: Renee Comet, National Cancer Institute</p>
    </div>
  );
}

const drawings: Record<string, ComponentType> = { terrain: Terrain, activities: Activities, hotdog: HotDog };

export default function Picture({ of }: { of?: string }) {
  if (!of) return null;
  const Drawing = drawings[of];
  if (Drawing) return <Drawing />;
  return (
    <div className="picture photo">
      {/* eslint-disable-next-line @next/next/no-img-element -- any image in /public */}
      <img src={of} alt="" loading="lazy" />
    </div>
  );
}
