import type { Metadata } from "next";
import Checker from "@/components/site/hotdog/Checker";
import Next from "@/components/site/Next";
import SmoothScroll from "@/components/site/SmoothScroll";
import Why from "@/components/site/Why";
import Picture from "@/components/site/work/pictures";
import { hotdog, projects } from "@/content/projects";
import "./hotdog.css";

const title = "Hot Dog or Not | Will Chung";
const description = hotdog.why;
const image = {
  url: "/og-hotdog.jpg",
  width: 1200,
  height: 630,
  alt: "Hot Dog or Not. A hot dog with mustard, lit from above against black.",
};

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, url: "/hotdog", siteName: "Will Chung", images: [image], locale: "en_US", type: "article" },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};

export default function HotDogPage() {
  return (
    <main data-page="hotdog">
      <SmoothScroll />
      <Checker picture={<Picture of={hotdog.picture} first />} count={projects.length}>
        <h1>{hotdog.name}</h1>
        <Why>The app from HBO’s Silicon Valley, built in a weekend.</Why>
      </Checker>
      <Next after={hotdog} />
    </main>
  );
}
