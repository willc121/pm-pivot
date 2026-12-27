export type Project = {
  name: string;
  year: string;
  /** Why it exists, or what it does. One to three plain sentences. */
  why: string;
  /** Anything that has happened since. Reads on from `why`. */
  since?: string;
  /** Leave out if there is nothing to open. */
  link?: { href: string; label: string };
  /** Shown where the link would be. */
  note?: string;
  /** A drawing from components/site/work/pictures.tsx, or the path of any image in /public. Optional. */
  picture?: string;
};

export const medevac: Project = {
  name: "MEDEVAC C2",
  year: "2026",
  why: "When I flew Army MEDEVAC missions, a landing report alone couldn’t tell a commander who had the patient. So I built a simulation that keeps track.",
  link: { href: "/medevac", label: "Follow the mission" },
  picture: "terrain",
};

export const secondBrain: Project = {
  name: "Second Brain",
  year: "2026",
  why: "There’s a lot to remember when you start a new job, so I made a tool that turns my emails, chats and meetings into notes. Then I made another one that finds to-dos I forgot to write down.",
  link: { href: "/second-brain", label: "Look inside" },
  picture: "web",
};

export const harvest: Project = {
  name: "Post-Quantum Encryption",
  year: "2026",
  why: "Someone could save your encrypted messages today and read them years from now with a quantum computer. Post-quantum encryption is made to stop that. I’m a product manager working on it at Microsoft, so I built a way to see it.",
  link: { href: "/post-quantum-encryption", label: "See it happen" },
  picture: "harvest",
};

export const garmin: Project = {
  name: "Garmin MCP server",
  year: "2025",
  why: "After nine years of wearing a Garmin, I had all this data and no way to just ask, “Am I overtraining?” So I connected it to Claude.",
  // This one went up January 1, 2026. Strava announced theirs June 1: press.strava.com/articles/strava-launches-mcp-connector
  since: "Strava launched its own version five months later.",
  link: { href: "/garmin_mcp", label: "See how it works" },
  picture: "activities",
};

export const hotdog: Project = {
  name: "Hot Dog or Not",
  year: "2025",
  why: "The app from HBO’s Silicon Valley, built in a weekend. Show it a photo and it tells you if it’s a hot dog.",
  link: { href: "/hotdog", label: "Try it" },
  picture: "hotdog",
};

/** The homepage list, in order. Add, cut or move a project here and the page follows. */
export const projects = [medevac, secondBrain, harvest, garmin, hotdog];
