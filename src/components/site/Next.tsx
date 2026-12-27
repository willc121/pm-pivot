import Link from "next/link";
import { projects, type Project } from "@/content/projects";
import Arrow from "./Arrow";
import Reveal from "./Reveal";
import { PartMarks } from "./scroll/Marks";
import Unbroken from "./Unbroken";
import Picture from "./work/pictures";

/** What to look at after a project: the next one in the homepage's order. */
export default function Next({ after }: { after: Project }) {
  const place = projects.indexOf(after);
  const next = [...projects.slice(place + 1), ...projects.slice(0, place)].find((project) => project.link);
  if (!next?.link) return null;
  return (
    <section className="next" data-scene="night" data-cover data-takes="0.9">
      <PartMarks />
      <Reveal>
        <Picture of={next.picture} />
      </Reveal>
      <Link className="next-link" href={next.link.href}>
        <span className="caption">Next</span>
        <strong>
          <Unbroken>{next.name}</Unbroken>
        </strong>
        <Arrow />
      </Link>
    </section>
  );
}
