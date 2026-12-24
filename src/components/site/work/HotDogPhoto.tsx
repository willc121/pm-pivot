"use client";

import { useLayoutEffect, useRef } from "react";
import { leave } from "../carry";

export default function HotDogPhoto({ first }: { first?: boolean }) {
  const ref = useRef<HTMLImageElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    return () => leave("hotdog", el);
  }, []);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- already sized, and next/image adds nothing here
    <img
      ref={ref}
      src="/work/hotdog.avif"
      srcSet="/work/hotdog-m.avif 1100w, /work/hotdog.avif 2000w"
      sizes="(max-width: 860px) 120vw, 72vw"
      width={2000}
      height={888}
      alt="A hot dog with mustard, lit from above against black."
      loading={first ? "eager" : "lazy"}
      fetchPriority={first ? "high" : undefined}
      decoding="async"
    />
  );
}
