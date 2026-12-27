import type { Metadata } from "next";
import Harvest from "@/components/site/harvest/Harvest";
import Notes from "@/components/site/harvest/Notes";
import Parts from "@/components/site/harvest/Parts";
import Real from "@/components/site/harvest/Real";
import Voices from "@/components/site/harvest/Voices";
import Next from "@/components/site/Next";
import SmoothScroll from "@/components/site/SmoothScroll";
import Unbroken from "@/components/site/Unbroken";
import { harvest, projects } from "@/content/projects";
import "./harvest.css";
import "./voices.css";

const title = "Post-Quantum Encryption | Will Chung";
const description = harvest.why;
const image = {
  url: "/og-post-quantum.jpg",
  width: 1200,
  height: 630,
  alt: "Post-Quantum Encryption. A wall of saved messages. One half can be read, and the other is still scrambled.",
};

export const metadata: Metadata = {
  title,
  description,
  openGraph: {
    title,
    description,
    url: "/post-quantum-encryption",
    siteName: "Will Chung",
    images: [image],
    locale: "en_US",
    type: "article",
  },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};

export default function HarvestPage() {
  return (
    <main data-page="harvest">
      <SmoothScroll />
      <Harvest voices={<Voices />} parts={<Parts />} real={<Real />} count={projects.length}>
        <h1>
          <Unbroken>{harvest.name}</Unbroken>
        </h1>
        <p className="say">
          <Unbroken>{harvest.why}</Unbroken>
        </p>
      </Harvest>
      <Notes />
      <Next after={harvest} />
    </main>
  );
}
