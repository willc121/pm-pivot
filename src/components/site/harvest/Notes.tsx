import { groups } from "@/content/readiness";
import Source from "./Source";

type Pair = [ready: number, not: number];
const add = (pairs: Pair[]) => pairs.reduce<Pair>(([a, b], [ready, not]) => [a + ready, b + not], [0, 0]);
const all = {
  name: "All",
  network: add(groups.map(({ network }) => network)),
  other: add(groups.map(({ other }) => other)),
};

/** How the quotes and the websites were checked, what that can and can't show, and where everything else came from. */
export default function Notes() {
  return (
    <section className="harvest-notes" data-scene="night" aria-labelledby="harvest-notes">
      <h2 id="harvest-notes" className="statement">How this was checked</h2>
      <div className="harvest-prose">
        <p>
          Every quote was checked against its original on December 25, 2026. Trimmed ones show “…”. The people quoted have no
          connection to this site.
        </p>
        <p>
          Each website was checked on December 24, 2026, by connecting to it the way a browser does. It counts as ready if it
          agreed to use quantum-safe encryption.
        </p>
        <p>
          This only checks the connection between you and the website. If a site uses a company like Cloudflare, it checks
          the connection to that company, not the one from there to the site’s own servers. It also says nothing about how
          your data is stored.
        </p>
        <p>
          Among sites that don’t use a company like that, the biggest banks, companies and contractors still did better. 24 of
          32 were ready, against 61 of 223 others. The biggest universities did worst, at 2 of 41.
        </p>
        <p>
          Even with a company like that, 12 sites weren’t ready. 11 of them still use an older version of secure connections,
          which can’t do this.
        </p>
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
        <p>
          The federal, small bank, city and county sites are random samples, so each of those numbers could be off by about 9
          points. The cities and counties all have .gov addresses. The biggest banks are ranked by assets, the universities by
          students, and the contractors by Pentagon contract dollars. The big companies are the rest of the S&amp;P 100. Sites
          that didn’t answer were left out.
        </p>
        <p>A second tool rechecked every site that wasn’t ready, and 128 that were. It disagreed on three at most.</p>
        <p>
          The sizes are published estimates for breaking a kind of encryption called RSA-2048:{" "}
          <Source href="https://arxiv.org/abs/1208.0928">2012</Source>,{" "}
          <Source href="https://arxiv.org/abs/1905.09749">2019</Source>,{" "}
          <Source href="https://arxiv.org/abs/2505.15917">2025</Source>, and three from 2026 (
          <Source href="https://arxiv.org/abs/2602.11457">one</Source>,{" "}
          <Source href="https://arxiv.org/abs/2603.28627">two</Source>,{" "}
          <Source href="https://arxiv.org/abs/2610.37839">three</Source>). The 2012 one is for a slightly shorter key. The 2026
          designs assume different hardware from the earlier ones, and some would take much longer to run. The most qubits
          reported so far is 6,100,{" "}
          <Source href="https://www.caltech.edu/about/news/caltech-team-sets-record-with-6100-qubit-array">
            at Caltech in 2025
          </Source>
          . They were held in place, not working as a computer.
        </p>
        <p>
          <Source href="https://blog.cloudflare.com/post-quantum-for-all/">Cloudflare</Source>,{" "}
          <Source href="https://techdocs.akamai.com/property-mgr/docs/pqc-client-to-edge">Akamai</Source> and{" "}
          <Source href="https://aws.amazon.com/about-aws/whats-new/2025/09/amazon-cloudfront-TLS-policy-post-quantum-support/">
            Amazon
          </Source>{" "}
          each explain how they turned on quantum-safe encryption for their customers. The digital IDs are called
          certificates. The first quantum-safe ones for public websites are planned for{" "}
          <Source href="https://letsencrypt.org/2026/12/03/crypto-algorithms">early 2027</Source>.
        </p>
        <p>
          Being ready here isn’t the same as meeting a government requirement. This uses public data only. The views are mine,
          not Microsoft’s.
        </p>
      </div>
    </section>
  );
}
