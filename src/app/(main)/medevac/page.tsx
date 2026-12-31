import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Arrow from "@/components/site/Arrow";
import Decision from "@/components/site/Decision";
import { FillText } from "@/components/site/Fill";
import Headline from "@/components/site/Headline";
import Next from "@/components/site/Next";
import { Marks, PartMarks } from "@/components/site/scroll/Marks";
import SmoothScroll from "@/components/site/SmoothScroll";
import { missionHeight, missionTimeline } from "@/components/site/stage/journey";
import { patientWith, steps, times, zulu } from "@/components/site/stage/mission";
import MissionText from "@/components/site/stage/MissionText";
import StepMap from "@/components/site/stage/StepMap";
import Why from "@/components/site/Why";
import { decision } from "@/content/medevac";
import { medevac, projects } from "@/content/projects";
import "./decide.css";

const title = "MEDEVAC C2 | Will Chung";
const description = "A simulated medical evacuation, from the first call to the hospital, and who has the patient at each step.";
const image = {
  url: "/og-medevac.jpg",
  width: 1200,
  height: 630,
  alt: "MEDEVAC C2, a simulated exercise. A C-130 crosses a rendered map of the Hindu Kush from Bagram toward Maymana.",
};

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, url: "/medevac", siteName: "Will Chung", images: [image], locale: "en_US", type: "article" },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};

const why =
  "When I flew Army DUSTOFF missions, we called in over the radio and operations logged the time. A landing report alone couldn’t tell a commander who had the patient or whether we could fly again.";

export default function Medevac() {
  return (
    <main data-page="medevac">
      <SmoothScroll />

      <div className="exercise">
        <Marks timeline={missionTimeline} />
        <p className="exercise-note caption">Simulated exercise</p>
        <section className="lead" data-scene="terrain" style={{ "--count": projects.length } as CSSProperties}>
          <Headline className="lead-pane" mission>
            <div className="map-window" data-map-window>
              <StepMap now={times.overview} far />
            </div>
            <h1>{medevac.name}</h1>
            <Why>{why}</Why>
            <div className="detail">
              <p className="caption">{medevac.year}</p>
              <p className="reason">
                So I built a simulation that tracks the landing and the handoff separately. The patient, calls and times
                are simulated. The Z after a time means UTC, the clock every pilot uses.
              </p>
              <a className="text-button" href="#decide">
                {decision.skip}
              </a>
              <p className="step-note caption">Simulated exercise</p>
            </div>
          </Headline>
        </section>

        <section
          className="mission"
          data-scene="night"
          data-when="still"
          style={{ "--screens": missionHeight.wheel, "--screens-touch": missionHeight.touch } as CSSProperties}
          aria-label="The mission"
        >
          <MissionText>
            <ol className="steps">
              {steps.map((step, i) => (
                <li key={step.at} data-step={i ? "next" : "now"}>
                  <StepMap now={step.at} far={step.at >= times.nextLaunch} />
                  <div>
                    <p className="step-clock">{zulu(step.at)}</p>
                    <p className="sentence">{step.text}</p>
                    <p className="step-holder">
                      <i className="patient" />
                      Patient with <strong>{patientWith(step.at)}</strong>
                    </p>
                    <p className="step-note caption">Simulated exercise</p>
                  </div>
                </li>
              ))}
            </ol>
          </MissionText>
        </section>
      </div>

      <section className="paper" data-scene="paper" data-takes="1.8">
        <PartMarks />
        <FillText className="statement" to={0.62}>
          The aircraft lands at 1130Z. The medical crew accepts care at 1150Z. Treating those as one event would put
          the wrong team on the record for 20 minutes.
        </FillText>
        <div className="paper-foot">
          <p className="caption">Simulated exercise</p>
          <a className="button" href="https://willc121.github.io/hangar/" target="_blank" rel="noreferrer">
            Run the simulation
            <Arrow out />
          </a>
        </div>
      </section>

      <Decision />

      <Next after={medevac} />
    </main>
  );
}
