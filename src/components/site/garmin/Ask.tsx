"use client";

import { useEffect, useRef, useState } from "react";
import Arrow from "../Arrow";
import { LONGEST_QUESTION, suggestions } from "./questions";

export type Asked = {
  question: string;
  answer?: string;
  /** Shown instead of an answer when something went wrong. */
  problem?: string;
  /** Whether asking the same thing again could help. */
  retry?: boolean;
};

/** Longer questions are set smaller, so the whole thing stays on screen. */
const sizeOf = ({ length }: string) => (length <= 36 ? "large" : length <= 84 ? "medium" : "small");

/** A real question box. Whatever gets asked is then set like the questions above it, with the answer beside it. */
export default function Ask({ asked, onAsk }: { asked: Asked | null; onAsk: (asked: Asked | null) => void }) {
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const latest = useRef(0);
  const leaving = useRef(0);

  const ask = async (words: string) => {
    const question = words.trim().replace(/\s+/g, " ");
    if (!question) return field.current?.focus();
    const turn = ++latest.current;
    onAsk({ question });
    setText("");
    let retry = true;
    const reply: { answer?: string; error?: string } = await fetch("/api/garmin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    })
      .then((response) => {
        retry = response.status >= 500;
        return response.json();
      })
      .catch(() => ({}));
    // They may have moved on to another question by now.
    if (turn !== latest.current) return;
    const problem = reply.error ?? "It couldn’t answer just now. Try again in a minute.";
    onAsk(reply.answer ? { question, answer: reply.answer } : { question, problem, retry });
  };

  // Waits a moment, so a tap on something below still lands where it was.
  const stopTyping = () => {
    window.clearTimeout(leaving.current);
    leaving.current = window.setTimeout(() => setTyping(false), 250);
  };

  // The box and the question replace each other, so keyboard focus moves along with them.
  const question = asked?.question;
  const before = useRef(question);
  useEffect(() => {
    if (question === before.current) return;
    before.current = question;
    if (question) stopTyping();
    (question ? heading : field).current?.focus({ preventScroll: true });
  }, [question]);

  // Browsers without field-sizing need the height set by hand.
  useEffect(() => {
    const el = field.current;
    if (!el || CSS.supports("field-sizing", "content")) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [text, question]);

  return (
    <div className="garmin-words" data-typing={typing || undefined}>
      {asked ? (
        <h2 ref={heading} tabIndex={-1} className="question" data-size={sizeOf(asked.question)}>
          “{asked.question}”
        </h2>
      ) : (
        <form
          className="field"
          data-size={sizeOf(text)}
          onSubmit={(event) => {
            event.preventDefault();
            ask(text);
          }}
        >
          <textarea
            ref={field}
            rows={1}
            value={text}
            maxLength={LONGEST_QUESTION}
            placeholder="Ask it something"
            aria-label="Ask about Will’s Garmin data"
            autoComplete="off"
            enterKeyHint="send"
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
              event.preventDefault();
              ask(text);
            }}
            onFocus={() => {
              window.clearTimeout(leaving.current);
              setTyping(true);
            }}
            onBlur={stopTyping}
          />
          <button type="submit" aria-label="Ask">
            <Arrow />
          </button>
        </form>
      )}
      <div className="answer">
        <p className="say" role="status" data-waiting={(asked && !asked.answer && !asked.problem) || undefined}>
          {/* The text comes in fresh each time, while the element that announces it stays. */}
          {asked && <span key={asked.answer ?? asked.problem}>{asked.answer ?? asked.problem ?? "Looking it up."}</span>}
        </p>
        {asked ? (
          <div className="again caption">
            {asked.retry && (
              <button type="button" className="text-button" onClick={() => ask(asked.question)}>
                Try again
              </button>
            )}
            <button
              type="button"
              className="text-button"
              onClick={() => {
                latest.current++;
                onAsk(null);
              }}
            >
              Ask something else
            </button>
          </div>
        ) : (
          <>
            <ul className="suggestions">
              {suggestions.map((suggestion) => (
                <li key={suggestion}>
                  <button type="button" className="text-button" onClick={() => ask(suggestion)}>
                    {suggestion}
                  </button>
                </li>
              ))}
            </ul>
            <p className="demo caption">A demo. The real one runs in Claude, on my computer.</p>
          </>
        )}
      </div>
    </div>
  );
}
