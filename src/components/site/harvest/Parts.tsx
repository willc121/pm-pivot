import type { ReactNode } from "react";
import { groups } from "@/content/readiness";
import Unbroken from "../Unbroken";
import Ruler from "./Ruler";
import { machines } from "./timeline";

const sum = (counts: number[]) => counts.reduce((total, count) => total + count, 0);
const network = groups.map((group) => group.network);
const other = groups.map((group) => group.other);
const total = sum([...network, ...other].flat());
/** How many out of a hundred were ready. */
const share = (counts: [number, number][]) => `${Math.round((100 * sum(counts.map(([ready]) => ready))) / sum(counts.flat()))}%`;

/** The big number. Symbols flicker over it while it settles. */
function Figure({ children, hidden, column }: { children: ReactNode; hidden?: boolean; column?: number }) {
  return (
    <p className="figure" data-column={column} aria-hidden={hidden}>
      <i className="symbols" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

/** The data, in the order it's scrolled through. The pictures are drawn behind it. */
export default function Parts() {
  return (
    <>
      <div className="harvest-part" data-part="ready">
        <Figure hidden>{share([...network, ...other])}</Figure>
        <h2 className="say">
          <span aria-hidden="true" className="noscript:hidden">
            Each square is a US website I checked. Three in four
          </span>
          {/* Screen readers can't see the squares, and without scripts nobody can. */}
          <span className="sr-only noscript:not-sr-only">Of {total} US websites I checked, three in four</span>{" "}
          <Unbroken>already have post-quantum encryption.</Unbroken>
        </h2>
      </div>

      <div className="harvest-part" data-part="network">
        <p className="harvest-tag heading" data-column={0}>
          On their own
        </p>
        <Figure column={0}>{share(other)}</Figure>
        <p className="harvest-tag heading" data-column={1}>
          With a company like Cloudflare
        </p>
        <Figure column={1}>{share(network)}</Figure>
        <h2 className="say">
          Almost every website that uses a company like Cloudflare has it. Most websites on their own don’t. Cloudflare
          sits between a website and its visitors, and it turned this on for its customers all at once.
        </h2>
      </div>

      <div className="harvest-part" data-part="machine">
        <Figure hidden>1 billion</Figure>
        <div className="say">
          <p data-size="1 billion">
            How close is anyone to breaking older encryption with a quantum computer? In 2012, researchers thought it would
            need a billion qubits, the tiny parts inside it that do the math.
          </p>
          <p data-size="20 million">By 2019, the estimate was 20 million.</p>
          <p data-size="1 million">
            By 2025, it was under 1 million. The fewer it needs, the sooner someone could build one.
          </p>
          <p data-size="100,000">
            In 2026, several new designs need fewer than 100,000. But so far, the most qubits anyone has put together is about
            6,000. Nobody knows when someone will get there.
          </p>
        </div>
        <Ruler from={machines[0].year} to={machines[machines.length - 1].year} years={[2012, 2019, 2026]} />
      </div>
    </>
  );
}
