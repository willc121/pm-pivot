import type { CSSProperties } from "react";
import Headline from "@/components/site/Headline";
import MotionToggle from "@/components/site/MotionToggle";
import SmoothScroll from "@/components/site/SmoothScroll";
import { place } from "@/components/site/stage/places/place";
import Work from "@/components/site/work/Work";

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
          <div className="opening-foot">
            <MotionToggle />
            <p className="caption">{place.caption}</p>
          </div>
        </Headline>
      </section>

      <Work />

      <section id="about" className="about" data-scene="night" data-cover tabIndex={-1}>
        <h2>About</h2>
        <ul>
          <li>Former Army MEDEVAC Black Hawk pilot</li>
          <li>MIT Sloan</li>
          <li>Product manager at Microsoft</li>
        </ul>
      </section>

      <section
        id="contact"
        className="contact"
        tabIndex={-1}
        style={
          {
            "--dusk": `url(${place.stills}/closing.avif)`,
            "--dusk-tall": `url(${place.stills}/closing-tall.avif)`,
            "--focus": `${place.focus[0] * 100}% ${place.focus[1] * 100}%`,
          } as CSSProperties
        }
      >
        <h2>Let’s talk.</h2>
        <p>Always down to chat about product, building things, or the occasional helicopter story.</p>
        <ul>
          <li>
            <a href="mailto:hello@willchung.io">Email</a>
          </li>
          <li>
            <a href="https://www.linkedin.com/in/willc121/" target="_blank" rel="noreferrer">
              LinkedIn
            </a>
          </li>
          <li>
            <a href="https://github.com/willc121" target="_blank" rel="noreferrer">
              GitHub
            </a>
          </li>
        </ul>
      </section>
    </main>
  );
}
