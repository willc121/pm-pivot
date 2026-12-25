/** Websites of one kind. Each pair is how many were ready and how many weren't. */
export type Group = { name: string; network: [number, number]; other: [number, number] };

/**
 * 729 US websites, checked on December 24, 2026, and counted once each. Ready means the site agreed to X25519MLKEM768 when
 * it was offered what a browser offers. `network` counts the ones behind a big delivery network, `other` the rest. Only the
 * counts are here, because this repository is public.
 *
 * The lists: the biggest banks are ranked by assets, the universities by students, and the contractors by Pentagon contract
 * dollars. The big companies are the rest of the S&P 100. The federal, small bank, city and county sites are random samples,
 * and the cities and counties all have .gov addresses. Sites that didn't answer were left out.
 *
 * The check: a site behind a network was checked up to the network, not from there to its own servers. A second tool
 * rechecked every site that wasn't ready, and 128 that were. It disagreed on three at most. Being ready isn't the same as
 * meeting a government requirement.
 *
 * What else it found: of the sites not behind a network, 24 of the 32 biggest banks, companies and contractors were ready,
 * against 61 of the 223 others. Behind one, 12 weren't. 11 of those still use TLS 1.2, which can't do this.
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
