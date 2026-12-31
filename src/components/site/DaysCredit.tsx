"use client";

import { usePathname } from "next/navigation";
import { decision } from "@/content/medevac";

/** Where the numbers behind the real days on MEDEVAC C2 come from. Only that page has them. */
export default function DaysCredit() {
  if (usePathname() !== "/medevac") return null;
  return (
    <span className="footer-days">
      {decision.days.credit.map((part) =>
        typeof part === "string" ? (
          part
        ) : (
          <a key={part.name} href={part.href} target="_blank" rel="noreferrer">
            {part.name}
          </a>
        ),
      )}
    </span>
  );
}
