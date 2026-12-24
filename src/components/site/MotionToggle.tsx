"use client";

import { setPaused, usePaused } from "./motion";

export default function MotionToggle() {
  const paused = usePaused();
  return (
    <button type="button" className="motion-toggle caption" onClick={() => setPaused(!paused)}>
      <svg viewBox="0 0 10 10" aria-hidden="true">
        {paused ? <path d="M2 1l7 4-7 4z" /> : <path d="M2 1h2v8H2zM6 1h2v8H6z" />}
      </svg>
      {paused ? "Play" : "Pause"}
      <span className="sr-only"> background motion</span>
    </button>
  );
}
