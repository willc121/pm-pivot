import type { CSSProperties } from "react";
import Distance from "@/components/site/about/Distance";
import Shots from "@/components/site/about/Shots";
import Headline from "@/components/site/Headline";
import MotionToggle from "@/components/site/MotionToggle";
import ScrambleLink from "@/components/site/ScrambleLink";
import SmoothScroll from "@/components/site/SmoothScroll";
import Picture from "@/components/site/work/pictures";
import Work from "@/components/site/work/Work";
import { photo } from "@/content/photo";
import { projects } from "@/content/projects";
import "./about.css";

export default function Home() {
  return (
    <main data-page="home">
      <SmoothScroll />

      <section className="opening" data-scene="terrain">
        <Headline className="opening-pane">
          <h1>
            <span className="line">
              <span>Former Army aviator </span>
            </span>
            <span className="line">
              <span>turned product manager.</span>
            </span>
          </h1>
          <p>Will Chung, Microsoft</p>
          <div className="opening-foot" data-foot>
            <MotionToggle />
            <p className="caption">{photo.subject}</p>
          </div>
        </Headline>
      </section>

      <Work
        pictures={projects.map(({ name, picture }) => (
          <Picture key={name} of={picture} />
        ))}
      />

      <section id="about" className="about" data-scene="night" data-cover tabIndex={-1}>
        <div className="about-pane">
          <h2>About</h2>
          <Shots />
          <ul className="facts">
            <li>Former Army MEDEVAC Black Hawk pilot</li>
            <li>Virginia Tech /&nbsp;MIT</li>
            <li>Product manager at Microsoft</li>
          </ul>
        </div>
      </section>

      <Distance />

      <section
        id="contact"
        className="contact"
        data-scene="night"
        tabIndex={-1}
        style={
          {
            "--dusk": `url(${photo.file("dusk", "wide", photo.wide.widths[1])}) ${photo.wide.peak.join("% ")}% / cover`,
            "--dusk-tall": `url(${photo.file("dusk", "tall", photo.tall.widths[1])}) ${photo.tall.peak.join("% ")}% / cover`,
          } as CSSProperties
        }
      >
        <h2>Let’s talk.</h2>
        <p>Always down to chat about product, building things, or the occasional helicopter story.</p>
        <ul>
          <li>
            <ScrambleLink href="mailto:hello@willchung.io">Email</ScrambleLink>
          </li>
          <li>
            <ScrambleLink href="https://www.linkedin.com/in/willc121/" target="_blank" rel="noreferrer">
              LinkedIn
            </ScrambleLink>
          </li>
          <li>
            <ScrambleLink href="https://github.com/willc121" target="_blank" rel="noreferrer">
              GitHub
            </ScrambleLink>
          </li>
        </ul>
      </section>
    </main>
  );
}
