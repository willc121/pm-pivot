"use client";

import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { arrivedFrom, glide } from "../carry";
import { isStill } from "../frame";
import Camera from "./Camera";
import { fit, fromFile, mountain, type Shot } from "./picture";
import { createRobotCheck, RobotProblem } from "./robot";

type State =
  | { at: "start"; note?: string }
  | { at: "camera" }
  | { at: "checking"; shot: Shot }
  | { at: "verdict"; shot: Shot; hotDog: boolean; left: number | null }
  | { at: "problem"; shot: Shot; problem: string; retry: boolean };

type Props = {
  /** The hot dog it opens on. */
  picture: ReactNode;
  /** The name and what it is. */
  children: ReactNode;
  /** How many projects the homepage lists. It decides how big the names are. */
  count: number;
};

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Lets the picture arrive before the verdict lands on it. */
const ARRIVAL = 700;

/** Shows it a photo and it says whether it's a hot dog. */
export default function Checker({ picture, children, count }: Props) {
  const section = useRef<HTMLElement>(null);
  const pane = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const robot = useRef<ReturnType<typeof createRobotCheck>>(null);
  const latest = useRef(0);
  const [state, setState] = useState<State>({ at: "start" });
  const [size, setSize] = useState({ width: 16, height: 10 });
  const [wordsTop, setWordsTop] = useState(0);
  const [asking, setAsking] = useState(false);
  const [dropping, setDropping] = useState(false);
  const { at } = state;
  const shot = "shot" in state ? state.shot : null;

  // The picture and the name carry on from the page they were on.
  useLayoutEffect(() => {
    const from = isStill() ? null : arrivedFrom("hotdog");
    if (!from) return;
    // By the next frame the page is back at its top, and nothing has been painted yet.
    const frame = requestAnimationFrame(() => {
      glide(pane.current!.querySelector("h1")!, from.name);
      if (!from.visible) return;
      section.current!.dataset.carried = "";
      glide(pane.current!.querySelector(".hotdog img")!, from.picture, true);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const el = pane.current!;
    const observer = new ResizeObserver(() => setSize({ width: el.clientWidth, height: el.clientHeight }));
    observer.observe(el);
    robot.current = createRobotCheck(box.current!, setAsking);
    return () => {
      observer.disconnect();
      robot.current!.remove();
    };
  }, []);

  useEffect(() => () => void (shot && URL.revokeObjectURL(shot.src)), [shot]);

  useEffect(() => {
    const el = words.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWordsTop(el.offsetTop));
    observer.observe(el);
    return () => observer.disconnect();
  }, [at, size]);

  // One view replaces another, so keyboard focus moves along with it.
  const before = useRef(at);
  useEffect(() => {
    const was = before.current;
    before.current = at;
    if (at === was) return;
    delete section.current!.dataset.carried;
    if (at === "start") {
      first.current!.focus({ preventScroll: true });
      // Not sooner, because it may want a click, and that shouldn't land on top of the verdict.
      robot.current!.renew();
    }
    if (at === "checking") heading.current!.focus({ preventScroll: true });
    if (was === "start") window.scrollTo({ top: 0, behavior: "instant" });
  }, [at]);

  const show = (next: State) => {
    latest.current++;
    setState(next);
  };

  const check = async (shot: Shot) => {
    show({ at: "checking", shot });
    const turn = latest.current;
    const arrived = pause(ARRIVAL);
    let next: State;
    try {
      const [photo, token] = await Promise.all([shot.send, robot.current!.take()]);
      // They may have moved on by now.
      if (turn !== latest.current) return;
      const response = await fetch("/api/classify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photo, token }),
      });
      const reply: { hotDog?: boolean; left?: number | null; error?: string } = await response.json().catch(() => ({}));
      next =
        typeof reply.hotDog === "boolean"
          ? { at: "verdict", shot, hotDog: reply.hotDog, left: reply.left ?? null }
          : {
              at: "problem",
              shot,
              problem: reply.error ?? "It couldn’t check that photo. Try again in a minute.",
              retry: response.status !== 429,
            };
    } catch (error) {
      next =
        error instanceof RobotProblem
          ? { at: "problem", shot, problem: error.message, retry: error.retry }
          : { at: "problem", shot, problem: "It couldn’t send the photo. Try again in a minute.", retry: true };
    }
    await arrived;
    if (turn === latest.current) setState(next);
  };

  const open = async (chosen: File | undefined) => {
    if (!chosen) return;
    const turn = ++latest.current;
    const shot = await fromFile(chosen).catch(() => null);
    if (turn !== latest.current) return;
    if (shot) check(shot);
    else show({ at: "start", note: "This browser can’t open that file. Try a JPEG or PNG." });
  };

  // A photo can be dropped anywhere on the page.
  const dropped = useEffectEvent(open);
  useEffect(() => {
    const over = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      setDropping(true);
    };
    const leave = (event: DragEvent) => {
      if (!event.relatedTarget) setDropping(false);
    };
    const drop = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      setDropping(false);
      dropped(event.dataTransfer.files[0]);
    };
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
  }, []);

  const placed = shot && fit(shot, size, wordsTop);
  const waiting = asking ? "First, confirm you’re not a robot." : "Checking the photo.";
  const verdict = state.at === "verdict" && (state.hotDog ? "Hot dog." : "Not hot dog.");
  const left =
    state.at === "verdict" && state.left !== null && `${state.left || "No"} ${state.left === 1 ? "check" : "checks"} left today`;
  const retry = state.at === "problem" && state.retry;
  /** Nothing more to try today, or here. */
  const done = (state.at === "problem" && !retry) || (state.at === "verdict" && state.left === 0);

  return (
    <section
      ref={section}
      className="checker"
      data-scene="terrain"
      data-at={at}
      data-dropping={dropping || undefined}
      style={{ "--count": count } as CSSProperties}
    >
      {/* The header turns solid as soon as this starts to move under it. */}
      <span className="anchor" data-scene="night" />
      <div ref={pane} className="checker-pane">
        {picture}

        {shot && placed && (
          <div className="shot" data-fit={placed.fit} data-frozen={shot.frozen}>
            {/* eslint-disable-next-line @next/next/no-img-element -- the visitor's own photo */}
            <img
              src={shot.src}
              alt={shot.alt}
              style={{
                objectPosition: placed.position,
                background: shot.preview && `url(${shot.preview}) ${placed.position} / cover`,
              }}
            />
            {shot.caption && <p className="picture-note caption">{shot.caption}</p>}
          </div>
        )}
        {at === "camera" && <Camera onTake={check} onClose={(note) => show({ at: "start", note })} />}

        {/* Shows only while the robot check needs a click. It stays put, because moving it would start it over. */}
        <div ref={box} className="robot" data-asking={asking || undefined} />

        <div className="checker-start" inert={at !== "start"}>
          <div>{children}</div>
          <div>
            <p className="say">
              {(state.at === "start" && state.note) || "Show it a photo and it tells you if it’s a hot dog."}
            </p>
            <div className="buttons">
              <button ref={first} type="button" className="button" onClick={() => file.current!.click()}>
                Choose a photo
              </button>
              <button type="button" className="button" data-outline onClick={() => show({ at: "camera" })}>
                Use the camera
              </button>
            </div>
            <input
              ref={file}
              type="file"
              accept="image/*"
              hidden
              onChange={(event) => {
                open(event.target.files?.[0]);
                // So the same photo can be chosen twice.
                event.target.value = "";
              }}
            />
            <p className="caption">
              No photo?{" "}
              <button type="button" className="text-button" onClick={() => check(mountain(size))}>
                Try a mountain
              </button>
            </p>
            <p className="caption">
              <span>Your photo goes to OpenAI to be checked.</span> <span>This site doesn’t keep it.</span>
            </p>
            <noscript>
              <p className="say">It needs JavaScript to check a photo.</p>
            </noscript>
          </div>
        </div>

        {shot && (
          <div ref={words} className="checker-result" data-clear={!placed?.under || undefined}>
            {state.at === "problem" ? (
              <h2 ref={heading} tabIndex={-1} className="sentence">
                {state.problem}
              </h2>
            ) : (
              <h2 ref={heading} tabIndex={-1} className="verdict">
                <span data-leaving={!!verdict || undefined} aria-hidden={!!verdict || undefined}>
                  Hot dog?
                </span>
                {verdict && <span>{verdict}</span>}
              </h2>
            )}
            <div className="buttons">
              {at === "checking" && <Waiting onCancel={() => show({ at: "start" })}>{waiting}</Waiting>}
              {left && <p className="caption">{left}</p>}
              {retry && (
                <button type="button" className="button" onClick={() => check(shot)}>
                  Try again
                </button>
              )}
              {at !== "checking" && (
                <button
                  type="button"
                  className="button"
                  data-outline={retry || undefined}
                  onClick={() => show({ at: "start" })}
                >
                  {done ? "Back" : "Try another"}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <p className="sr-only" role="status">
        {at === "checking" && waiting}
        {verdict && `${verdict} ${left ? `${left}.` : ""}`}
        {state.at === "problem" && state.problem}
        {state.at === "start" && state.note}
      </p>
    </section>
  );
}

/** Offers a way out if it takes a while. */
function Waiting({ children, onCancel }: { children: string; onCancel: () => void }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 6000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <>
      <p className="caption">{children}</p>
      {slow && (
        <button type="button" className="button" data-outline onClick={onCancel}>
          Cancel
        </button>
      )}
    </>
  );
}
