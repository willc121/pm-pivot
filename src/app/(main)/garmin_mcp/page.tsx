import type { Metadata } from "next";
import Arrow from "@/components/site/Arrow";
import { FillText } from "@/components/site/Fill";
import Garmin from "@/components/site/garmin/Garmin";
import Next from "@/components/site/Next";
import { PartMarks } from "@/components/site/scroll/Marks";
import SmoothScroll from "@/components/site/SmoothScroll";
import Why from "@/components/site/Why";
import { answers } from "@/content/answers";
import { captions, fitness, history, story } from "@/content/garmin";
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
  ["get_training_load", "How hard the last weeks were"],
  ["get_heart_rate_zones", "From easy to all out"],
  ["get_hrv", "How well I’m recovering"],
  ["get_health_summary", "All of it, briefly"],
  ["get_sleep", "How long I slept"],
];

export default function GarminPage() {
  return (
    <main data-page="garmin">
      <SmoothScroll />

      <Garmin
        history={history}
        fitness={fitness}
        story={story}
        captions={captions}
        answers={answers}
        count={projects.length}
      >
        <div className="garmin-words">
          <div>
            <h1>{garmin.name}</h1>
            <Why>{why}</Why>
          </div>
          <div className="answer">
            <p className="caption">{garmin.year}</p>
            <p className="say">
              So I connected it to Claude. Now I can ask in plain English, and it looks up the answer.
            </p>
          </div>
        </div>
      </Garmin>

      <section className="paper how" data-scene="paper" data-takes="1.3">
        <PartMarks />
        <FillText className="statement" to={0.62}>
          Strava’s version knows my races better. Mine knows how I’m recovering, which is what I built it for.
        </FillText>
        <p className="say how-now">
          It started as nine years of exports in a database. Now it reads straight from Garmin, and gives Claude seven
          ways to look things up.
        </p>
        <dl className="tools">
          {tools.map(([name, what]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{what}</dd>
            </div>
          ))}
        </dl>
        <div className="paper-foot">
          <p className="caption">
            Strava launched its own version in June 2026. I asked both in Claude, on Opus 5.6, on December 24, 2026.
            Answers shortened.
          </p>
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
