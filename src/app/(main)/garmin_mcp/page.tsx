import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Arrow from "@/components/site/Arrow";
import { FillText } from "@/components/site/Fill";
import Garmin from "@/components/site/garmin/Garmin";
import Next from "@/components/site/Next";
import SmoothScroll from "@/components/site/SmoothScroll";
import { captions, fitness, focus, history, questions } from "@/content/garmin";
import { garmin, projects } from "@/content/projects";
import "./garmin.css";

const title = "Garmin MCP server | Will Chung";
const description = garmin.why;
const image = {
  url: "/og-garmin.jpg",
  width: 1200,
  height: 630,
  alt: "Garmin MCP server. Every activity on Will Chung’s Garmin, drawn as one line each.",
};

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, url: "/garmin_mcp", siteName: "Will Chung", images: [image], locale: "en_US", type: "article" },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};

const why = "After nine years of wearing a Garmin, I had all this data and no way to just ask, “Am I overtraining?”";

// The same seven his server lists: github.com/willc121/garmin-mcp-server
const tools = [
  ["get_activities", "What I did, how far, how long"],
  ["get_vo2max", "Aerobic fitness over time"],
  ["get_sleep", "How long I slept"],
  ["get_race_predictions", "Predicted times, 5K to marathon"],
  ["get_heart_rate_zones", "From easy to all out"],
  ["get_health_summary", "All of it, briefly"],
  ["get_training_load", "“Am I overtraining?”"],
];

export default function GarminPage() {
  return (
    <main data-page="garmin">
      <SmoothScroll />

      <Garmin
        history={history}
        fitness={fitness}
        captions={captions}
        questions={questions}
        focus={focus}
        count={projects.length}
      >
        <div className="garmin-words">
          <div>
            <h1>{garmin.name}</h1>
            <p className="lead-why">
              {why.split(" ").map((word, i) => (
                <span key={i} style={{ "--i": i } as CSSProperties}>
                  {word}{" "}
                </span>
              ))}
            </p>
          </div>
          <div className="answer">
            <p className="caption">{garmin.year}</p>
            <p className="say">
              So I connected it to Claude. Now I can ask in plain English, and it looks up the answer.
            </p>
          </div>
        </div>
      </Garmin>

      <section className="paper how" data-scene="paper">
        <FillText className="statement" to={0.62}>
          Garmin’s export was too big to query directly, so I loaded nine years of it into a database and gave Claude
          seven ways to look things up.
        </FillText>
        <dl className="tools">
          {tools.map(([name, what]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{what}</dd>
            </div>
          ))}
        </dl>
        <div className="paper-foot">
          <p className="caption">Strava launched its own version in June 2026.</p>
          <a className="button" href="https://github.com/willc121/garmin-mcp-server" target="_blank" rel="noreferrer">
            Get the code
            <Arrow out />
          </a>
        </div>
      </section>

      <Next after={garmin} />
    </main>
  );
}
