import type { ComponentType } from "react";
import { captions, history } from "@/content/garmin";
import Key from "../garmin/Key";
import Plot from "../garmin/Plot";
import { times } from "../stage/mission";
import StepMap from "../stage/StepMap";
import HotDogPhoto from "./HotDogPhoto";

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

function HotDog({ first }: { first?: boolean }) {
  return (
    <div className="picture hotdog">
      <HotDogPhoto first={first} />
      <p className="picture-note caption">Photo: Renee Comet, National Cancer Institute</p>
    </div>
  );
}

const drawings: Record<string, ComponentType<{ first?: boolean }>> = { terrain: Terrain, activities: Activities, hotdog: HotDog };

/**
 * A project's picture. Rendered on the server, so the Garmin file behind the chart never ships to the browser.
 * `first` is for a page that opens on it.
 */
export default function Picture({ of, first }: { of?: string; first?: boolean }) {
  if (!of) return null;
  const Drawing = drawings[of];
  if (Drawing) return <Drawing first={first} />;
  return (
    <div className="picture photo">
      {/* eslint-disable-next-line @next/next/no-img-element -- any image in /public */}
      <img src={of} alt="" loading="lazy" />
    </div>
  );
}
