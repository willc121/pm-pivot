import Unbroken from "../Unbroken";
import Source from "./Source";

/** What the demo really does, and the one thing it pretends. Shown in a dialog. */
export default function Real() {
  return (
    <div className="harvest-page">
      <h2 id="harvest-real" className="statement" tabIndex={-1}>The encryption is real. The quantum computer is pretend.</h2>
      <div className="harvest-prose">
        <p>
          <Unbroken>
            Your message was really encrypted in this browser, twice. One copy used the older kind, which plenty of sites and
            apps still use. The other added the post-quantum kind, which browsers and many big sites have already switched
            to. Once they settle, the scrambled letters come from your message’s real encrypted bytes.
          </Unbroken>
        </p>
        <p>
          <Unbroken>
            No one has shown a quantum computer that can break either kind. So when the year came, this page handed over the
            keys it would have to work out, for both copies. The older copy really opened. The post-quantum copy really
            failed. It needs one more secret, and there’s no known practical way to break that part.
          </Unbroken>
        </p>
        <p>
          The year is a guess. This page picks one at random from 2030 to 2040 each time you play. In a{" "}
          <Source href="https://globalriskinstitute.org/publication/quantum-threat-timeline-report-2025b/">2025 survey</Source>,
          26 experts were asked when a quantum computer could break a similar kind of older encryption. They put the odds at
          28 to 49% within 10 years, and 51 to 70% within 15.
        </p>
        <p>
          The saving isn’t pretend. In December 2026, the{" "}
          <Source href="https://www.nsa.gov/Press-Room/Press-Releases-Statements/Press-Release-View/Article/4662430/nsa-advises-immediate-transition-to-post-quantum-cryptography-to-protect-nation/">
            NSA said
          </Source>{" "}
          adversaries are already collecting encrypted information, to read once they can.
        </p>
        <p>
          Quantum computers may not be the only threat. That same month,{" "}
          <Source href="https://openai.com/index/joint-statement-recent-advances-cryptography/">OpenAI and Anthropic said</Source>{" "}
          they had each found weaknesses in some of the encryption that protects the internet, while testing new AI
          models.{" "}
          <Unbroken>
            They say the weaknesses don’t affect the new post-quantum standards, and aren’t an immediate threat to the
            public.
          </Unbroken>
        </p>
        <p>
          The other messages are made up. A real quantum computer would have to break each one separately, not all at once.
          Yours never left this page.
        </p>
        <p className="caption">
          Older: X25519, then AES-256-GCM.
          <br />
          <Unbroken>Post-quantum: X25519MLKEM768, then AES-256-GCM.</Unbroken>
        </p>
        <form method="dialog">
          <button type="submit" className="button">
            Close
          </button>
        </form>
      </div>
    </div>
  );
}
