"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { isStill, onFrame, PINNED, startOver } from "./frame";
import ScrambleLink from "./ScrambleLink";

const links = [
  { href: "/#work", label: "Work" },
  { href: "/#about", label: "About" },
  { href: "/#contact", label: "Contact" },
];

/** Starts the homepage over, like a refresh without the flash. Next ignores a link to the page you're already on. */
function goHome(event: { preventDefault: () => void }) {
  // Tab starts from the beginning again, as on a new page.
  document.body.tabIndex = -1;
  document.body.focus({ preventScroll: true });
  document.body.removeAttribute("tabindex");
  if (location.pathname !== "/") return;
  event.preventDefault();
  // Before the jump, or Safari's Back button would land at the top too.
  if (location.href !== `${location.origin}/`) history.pushState(null, "", "/");
  startOver();
  document
    .querySelector(".opening h1")
    ?.getAnimations({ subtree: true })
    .forEach((line) => {
      line.currentTime = 0;
    });
}

function Bar({ copy = false }: { copy?: boolean }) {
  const tabIndex = copy ? -1 : undefined;
  return (
    <>
      <Link href="/" className="wordmark" tabIndex={tabIndex} onNavigate={goHome}>
        Will Chung
      </Link>
      <nav aria-label={copy ? undefined : "Main"}>
        {links.map((link) => (
          <ScrambleLink key={link.href} href={link.href} tabIndex={tabIndex}>
            {link.label}
          </ScrambleLink>
        ))}
      </nav>
    </>
  );
}

/** Takes the color of the scene behind it. A second copy covers the moment two scenes share the bar. */
export default function Header() {
  const bar = useRef<HTMLElement>(null);
  const next = useRef<HTMLDivElement>(null);
  const path = usePathname();

  useEffect(() => {
    const [main, copy] = [bar.current!, next.current!];
    const wide = window.matchMedia(PINNED);
    let scenes: { name: string; top: number }[] = [];
    const measure = () => {
      // Text needs a solid bar once it scrolls under it. Where that starts depends on what is pinned.
      const layout = isStill() ? "still" : wide.matches ? "pinned" : "flow";
      scenes = [...document.querySelectorAll<HTMLElement>(`[data-scene]:is(:not([data-when]), [data-when~=${layout}])`)].map(
        (el) => ({ name: el.dataset.scene!, top: el.getBoundingClientRect().top + window.scrollY }),
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    // Once it knows how far away he is, the number moves without making the page any taller.
    document.querySelectorAll(".far-pane > *").forEach((el) => observer.observe(el));
    measure();
    const stop = onFrame(({ scroll }) => {
      const index = Math.max(0, scenes.findLastIndex((scene) => scene.top <= scroll + 0.5));
      const current = scenes[index]?.name ?? "terrain";
      const following = scenes[index + 1];
      main.dataset.on = current;
      const edge = following ? following.top - scroll : Infinity;
      const split = edge < main.offsetHeight;
      copy.hidden = !split;
      main.style.clipPath = split ? `inset(0 0 calc(100% - ${edge}px) 0)` : "";
      if (split) {
        copy.dataset.on = following!.name;
        copy.style.clipPath = `inset(${edge}px 0 0 0)`;
      }
    });
    return () => {
      stop();
      observer.disconnect();
    };
  }, [path]);

  return (
    <>
      <header ref={bar} className="bar" data-on="terrain">
        <Bar />
      </header>
      <div ref={next} className="bar" aria-hidden="true" hidden>
        <Bar copy />
      </div>
    </>
  );
}
