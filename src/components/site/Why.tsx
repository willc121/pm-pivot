import type { CSSProperties } from "react";

/** The line under a project's name. Its words light up in order. */
export default function Why({ children }: { children: string }) {
  return (
    <p className="lead-why">
      {children.split(" ").map((word, i) => (
        <span key={i} style={{ "--i": i } as CSSProperties}>
          {word}{" "}
        </span>
      ))}
    </p>
  );
}
