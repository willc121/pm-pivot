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
      <div className="harvest-part" data-part="ask">
        <Figure hidden>{total}</Figure>
        <h2 className="say">
          Could someone save what you send to a website and read it later? That depends on the site. Here are {total} in the
          US, from big banks to city halls.
        </h2>
      </div>

      <div className="harvest-part" data-part="ready">
        <Figure hidden>{share([...network, ...other])}</Figure>
        <h2 className="say">
          <Unbroken>
            Three in four already have post-quantum encryption. Keep your browser up to date and it turns on by itself.
          </Unbroken>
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
          <Unbroken>
            Most of these websites use a company like Cloudflare, which sits between them and their visitors. Cloudflare
            turned on post-quantum encryption for its customers, all at once. The rest usually have to do it themselves. Most
            haven’t.
          </Unbroken>
        </h2>
      </div>

      <div className="harvest-part" data-part="machine">
        <Figure hidden>1 billion</Figure>
        <div className="say">
          <p data-size="1 billion">
            How long do we have? In 2012, researchers thought breaking a common older kind of encryption would take a billion
            qubits, the basic parts of a quantum computer.
          </p>
          <p data-size="20 million">By 2019, the estimate was 20 million.</p>
          <p data-size="1 million">
            By 2025, it was under 1 million. The smaller the machine, the sooner someone could build it.
          </p>
          <p data-size="100,000">
            In 2026, several designs need fewer than 100,000. The most qubits anyone has put together is about 6,000.
          </p>
        </div>
        <Ruler from={machines[0].year} to={machines[machines.length - 1].year} years={[2012, 2019, 2026]} />
      </div>

      <div className="harvest-part" data-part="left">
        <Figure hidden>0</Figure>
        <h2 className="say">
          There’s one more problem. A website also has to prove it’s real, so nobody can pretend to be your bank. None of
          the {total} can do that in a quantum-safe way yet, because the new digital IDs for it aren’t out.
        </h2>
      </div>
    </>
  );
}
