import type { ComponentType } from "react";
import { captions, history } from "@/content/garmin";
import Key from "../garmin/Key";
import Plot from "../garmin/Plot";
import { times } from "../stage/mission";
import StepMap from "../stage/StepMap";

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

function Activities() {
  return (
    <div className="picture activities">
      <div className="activities-key caption">
        <Key />
        <p>{captions.activities}. The longer the line, the longer it took.</p>
      </div>
      <Plot history={history} />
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
        decoding="async"
      />
      <p className="picture-note caption">Photo: Renee Comet, National Cancer Institute</p>
    </div>
  );
}

const drawings: Record<string, ComponentType> = { terrain: Terrain, activities: Activities, hotdog: HotDog };

/** A project's picture. Rendered on the server, so the Garmin file behind the chart never ships to the browser. */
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
