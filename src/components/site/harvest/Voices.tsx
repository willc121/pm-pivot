import { voices, type Voice } from "@/content/voices";
import Unbroken from "../Unbroken";

/** Papers and sites that set their headlines in a serif. */
const serif = new Set([
  "The Guardian",
  "The New York Times",
  "The Wall Street Journal",
  "Financial Times",
  "The Washington Post",
  "TIME",
  "Semafor",
  "POLITICO",
  "The Record",
  "Scientific American",
  "Bruce Schneier",
  "Shafi Goldwasser",
]);
/** Printed or shown on something light. The rest are dark. */
const light = new Set([
  "Semafor",
  "The Guardian",
  "The New York Times",
  "The Wall Street Journal",
  "Financial Times",
  "WIRED",
  "BBC",
  "TIME",
  "Scientific American",
  "USA TODAY",
  "The Washington Post",
  "POLITICO",
  "The Record",
  "Gizmodo",
  "Apple",
  "Google",
  "Signal",
  "Bruce Schneier",
  "Shafi Goldwasser",
  "UK National Cyber Security Centre",
  "Germany’s cybersecurity office",
  "Meta",
  "Sundar Pichai",
  "Rob Joyce",
  "Andy Greenberg",
  "Guillermo Rauch",
]);

/** One of them, as the kind of thing it was said in. It opens the original. */
function Piece({ id, kind, name, role, where, date, text, lang, english, note, url, size, lead, finale }: Voice) {
  const paper = kind === "release" || kind === "statement" || light.has(name);
  return (
    <li
      className="voice"
      data-id={id}
      data-kind={kind}
      data-size={size}
      data-paper={paper || undefined}
      data-serif={serif.has(name) || undefined}
      data-lead={lead}
      data-finale={finale}
    >
      <a href={url} target="_blank" rel="noreferrer">
        <span className="voice-who">
          <b>{name}</b>
          {role && (
            <span>
              <Unbroken>{role}</Unbroken>
            </span>
          )}
        </span>
        <span className="voice-text" lang={lang}>
          {text}
        </span>
        {english && <span className="voice-more">{english}</span>}
        {note && <span className="voice-more">{note}</span>}
        <span className="voice-from">
          <span>{where}</span>
          {date && <span>{date}</span>}
        </span>
      </a>
    </li>
  );
}

/** Real people and organizations on post-quantum encryption, flying in until they make one wall. */
export default function Voices() {
  return (
    <>
      <div className="sentence voices-lines">
        {/* The first line is for anyone who skipped the demo. The other two follow its made-up messages. */}
        <p data-line="real">Here’s what people are saying about it.</p>
        <p data-line="madeUp" data-played="" hidden>
          The messages you just saw were made up.
        </p>
        <p data-line="real" data-played="" hidden>
          These are real.
        </p>
      </div>
      <ul className="voices" aria-label="What people have said. Each one opens the original in a new tab.">
        {voices.map((voice) => (
          <Piece key={voice.id} {...voice} />
        ))}
      </ul>
      <div className="voices-told">
        <p className="say">
          <Unbroken>
            In December 2026, the NSA told the people who run America’s most sensitive systems to speed up the switch to
            post-quantum encryption. AI had just found weak spots in some of the encryption the internet uses today.
          </Unbroken>
        </p>
        <p className="caption voices-hint" aria-hidden="true">
          <span>Point at one to read it.</span>
          <span>Tap one to read it.</span>
        </p>
      </div>
    </>
  );
}
