import type { ComponentType } from "react";
import { captions, history } from "@/content/garmin";
import Key from "../garmin/Key";
import Plot from "../garmin/Plot";
import { sealPicture } from "../harvest/sealed";
import { times } from "../stage/mission";
import StepMap from "../stage/StepMap";
import HarvestPicture from "./HarvestPicture";
import HotDogPhoto from "./HotDogPhoto";
import WebPicture from "./WebPicture";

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

/** Encrypted here, on the server, so the browser gets a picture and not the code behind it. */
const sealed = sealPicture();
function Harvest() {
  return (
    <div className="picture harvest-picture">
      <HarvestPicture {...sealed} />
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

/** His own web of notes. The page behind it has the live one. */
function Web() {
  return (
    <div className="picture photo web-picture">
      <WebPicture />
    </div>
  );
}

const drawings: Record<string, ComponentType<{ first?: boolean }>> = {
  terrain: Terrain,
  web: Web,
  harvest: Harvest,
  activities: Activities,
  hotdog: HotDog,
};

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
