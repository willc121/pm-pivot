import type { Metadata } from "next";
import Brain from "@/components/site/brain/Brain";
import Source from "@/components/site/harvest/Source";
import Next from "@/components/site/Next";
import { PartMarks } from "@/components/site/scroll/Marks";
import SmoothScroll from "@/components/site/SmoothScroll";
import Why from "@/components/site/Why";
import { projects, secondBrain } from "@/content/projects";
import "./brain.css";

const title = "Second Brain | Will Chung";
const description = secondBrain.why;
const image = {
  url: "/og-second-brain.jpg",
  width: 1200,
  height: 630,
  alt: "Second Brain. Will Chung’s own notes as a web of colored dots, with a line between any two that are linked.",
};

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, url: "/second-brain", siteName: "Will Chung", images: [image], locale: "en_US", type: "article" },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};

export default function SecondBrainPage() {
  return (
    <main data-page="second-brain">
      <SmoothScroll />
      <Brain count={projects.length}>
        <div className="brain-words">
          <div>
            <h1>{secondBrain.name}</h1>
            <Why>
              There’s a lot to remember when you start a new job, so I made a tool that turns my emails, chats and meetings into notes.
            </Why>
          </div>
          <div className="answer">
            <p className="caption">{secondBrain.year}</p>
            <p className="say">
              I started it in April. Each dot is a note, and the lines show which ones are linked.
            </p>
          </div>
        </div>
      </Brain>

      <section className="brain-notes" data-scene="night" data-takes="1.3" aria-labelledby="brain-notes">
        <PartMarks />
        <h2 id="brain-notes" className="statement">
          About this page
        </h2>
        <div className="brain-prose">
          <p>The messages are real, with names and details taken out.</p>
          <p>
            The notes are real too, with most of the titles taken out. They’re kept in my work account, not on this site.
          </p>
          <p>Both tools run on AI that I get through work.</p>
          <p>
            I got the idea of linking notes this way from{" "}
            <Source href="https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f">Andrej Karpathy</Source>, an AI
            researcher.
          </p>
          <p>I work at Microsoft, but the views here are my own.</p>
        </div>
      </section>

      <Next after={secondBrain} />
    </main>
  );
}
