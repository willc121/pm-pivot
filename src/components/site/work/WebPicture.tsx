"use client";

import { useLayoutEffect, useRef } from "react";
import { leave } from "../carry";

export default function WebPicture() {
  const ref = useRef<HTMLImageElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    return () => leave("second-brain", el);
  }, []);
  return (
    <picture>
      <source media="(max-width: 860px)" srcSet="/work/second-brain-m.avif" />
      <img
        ref={ref}
        src="/work/second-brain.avif"
        width={2400}
        height={1500}
        alt="My notes as more than a thousand colored dots, with a thin line between any two that are linked."
        loading="lazy"
        decoding="async"
      />
    </picture>
  );
}
