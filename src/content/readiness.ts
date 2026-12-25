/** Websites of one kind. Each pair is how many were ready and how many weren't. */
export type Group = { name: string; network: [number, number]; other: [number, number] };

/**
 * 729 US websites, checked on December 24, 2026, and counted once each. Ready means the site agreed to X25519MLKEM768 when
 * it was offered what a browser offers. `network` counts the ones behind a big delivery network, `other` the rest. Only the
 * counts are here, because this repository is public.
 */
export const groups: Group[] = [
  { name: "Biggest banks", network: [86, 2], other: [5, 3] },
  { name: "Other big companies", network: [73, 4], other: [8, 1] },
  { name: "Top Pentagon contractors", network: [33, 2], other: [11, 4] },
  { name: "Federal sites", network: [65, 2], other: [8, 25] },
  { name: "Small banks", network: [58, 0], other: [10, 30] },
  { name: "City sites", network: [44, 0], other: [22, 34] },
  { name: "County sites", network: [47, 0], other: [19, 34] },
  { name: "Biggest universities", network: [56, 2], other: [2, 39] },
];
