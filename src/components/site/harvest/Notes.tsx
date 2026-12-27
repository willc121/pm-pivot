import { groups } from "@/content/readiness";
import { PartMarks } from "../scroll/Marks";
import Source from "./Source";

type Pair = [ready: number, not: number];
const add = (pairs: Pair[]) => pairs.reduce<Pair>(([a, b], [ready, not]) => [a + ready, b + not], [0, 0]);
const all = {
  name: "All",
  network: add(groups.map(({ network }) => network)),
  other: add(groups.map(({ other }) => other)),
};
const total = add([all.network, all.other]).reduce((ready, not) => ready + not);

/** Each estimate of how big the quantum computer has to be, by when it came out. */
const estimates = [
  ["2012", "https://arxiv.org/abs/1208.0928"],
  ["2019", "https://arxiv.org/abs/1905.09749"],
  ["2025", "https://arxiv.org/abs/2505.15917"],
  ["Feb 2026", "https://arxiv.org/abs/2602.11457"],
  ["Mar 2026", "https://arxiv.org/abs/2603.28627"],
  ["Oct 2026", "https://arxiv.org/abs/2610.37839"],
];
/** The most qubits so far, and how three companies turned it on for their customers. */
const others = [
  ["Caltech", "https://www.caltech.edu/about/news/caltech-team-sets-record-with-6100-qubit-array"],
  ["Cloudflare", "https://blog.cloudflare.com/post-quantum-for-all/"],
  ["Akamai", "https://techdocs.akamai.com/property-mgr/docs/pqc-client-to-edge"],
  ["Amazon", "https://aws.amazon.com/about-aws/whats-new/2025/09/amazon-cloudfront-TLS-policy-post-quantum-support/"],
];

/** How the websites and the quotes were checked, and where everything else came from. */
export default function Notes() {
  return (
    <section className="harvest-notes" data-scene="night" data-takes="1.3" aria-labelledby="harvest-notes">
      <PartMarks />
      <h2 id="harvest-notes" className="statement">How this was checked</h2>
      <div className="harvest-prose">
        <p>
          I checked all {total} websites with a script on December 24, 2026. It connects to each one the way a browser does,
          so it only covers that connection, not what happens to your data after that. The federal, small bank, city and
          county sites are random samples, so those numbers could be off by about 9 points.
        </p>
        {/* The chart already shows these. This is for screen readers, and for when there are no scripts to draw it. */}
        <div className="sr-only noscript:not-sr-only">
          <table>
            <caption className="sr-only">Websites ready, by kind</caption>
            <thead>
              <tr>
                <th scope="col">Ready</th>
                <th scope="col">All</th>
                <th scope="col">With a company like Cloudflare</th>
                <th scope="col">On their own</th>
              </tr>
            </thead>
            <tbody>
              {[...groups, all].map(({ name, network, other }) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  {[add([network, other]), network, other].map(([ready, not], i) => (
                    <td key={i}>
                      {ready} of {ready + not}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Every quote was checked against its original on December 25, 2026. The people quoted have no connection to this
          site.
        </p>
        <p>The quantum computer sizes are published estimates, each for a different design.</p>
        <p>This uses public data. The views are mine, not Microsoft’s.</p>
        <p className="caption harvest-sources">
          Sources{" "}
          {estimates.map(([when, href]) => (
            <Source key={href} href={href} label={`${when} estimate`}>
              {when}
            </Source>
          ))}
          {others.map(([name, href]) => (
            <Source key={href} href={href}>
              {name}
            </Source>
          ))}
        </p>
      </div>
    </section>
  );
}
