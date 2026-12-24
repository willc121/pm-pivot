import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The cache once put an old stylesheet in a new build. Building from scratch takes about a second longer.
  experimental: { turbopackFileSystemCacheForBuild: false },
  async redirects() {
    return [{ source: "/projects", destination: "/#work", permanent: false }];
  },
  async headers() {
    return [
      {
        source: "/:folder(rainier|terrain|work)/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
    ];
  },
};

export default nextConfig;
