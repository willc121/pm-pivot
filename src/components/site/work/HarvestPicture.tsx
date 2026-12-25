"use client";

import { useLayoutEffect, useRef } from "react";
import { leave } from "../carry";
import { drawPicture } from "../harvest/picture";
import type { Sealed } from "../harvest/sealed";

export default function HarvestPicture({ lines, older, safe }: Sealed) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const stop = drawPicture(el, { lines, older, safe });
    return () => {
      leave("harvest", el);
      stop();
    };
  }, [lines, older, safe]);
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={`A wall of saved messages, in two halves. The half sent with older encryption can be read, starting with “${lines[0]}” The half sent with quantum-safe encryption is still scrambled.`}
    />
  );
}
