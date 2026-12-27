import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // The cache once put an old stylesheet in a new build. Building from scratch takes about a second longer.
    turbopackFileSystemCacheForBuild: false,
    // Stops Next from asking the npm registry about its own updates on every build.
    agentUpgrade: false,
  },
  async redirects() {
    return [
      { source: "/projects", destination: "/#work", permanent: false },
      // The link in his Garmin README.
      { source: "/garmin", destination: "/garmin_mcp", permanent: false },
      // What the encryption page was called at first.
      { source: "/harvest-now-decrypt-later", destination: "/post-quantum-encryption", permanent: true },
      { source: "/og-harvest.jpg", destination: "/og-post-quantum.jpg", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/:folder(rainier|terrain|work|about)/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
    ];
  },
};

export default nextConfig;
