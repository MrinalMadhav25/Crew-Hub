import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Google profile pictures are rendered with plain <img> via the Avatar
  // component, so no remote image config is needed.

  // Pages moved under /c/[crewId]/ when Crew Hub became multi-crew. Old bookmarks
  // go to "/", which opens the last used crew.
  async redirects() {
    return ["/today", "/feed", "/blockers", "/blockers/:path*", "/admin"].map((source) => ({
      source,
      destination: "/",
      permanent: false,
    }));
  },
};

export default nextConfig;
