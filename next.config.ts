import path from "node:path";

import type { NextConfig } from "next";

const common = [
  { key: "Referrer-Policy", value: "no-referrer" }, // codes live in URLs; never leak them
  { key: "X-Content-Type-Options", value: "nosniff" },
];

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.join(process.cwd()),
  async headers() {
    return [
      // Audience screens (/play, /screen, /embed) deliberately send NO frame-blocking headers (no X-Frame-Options,
      // no frame-ancestors), so Slides/PowerPoint/any site can embed them. Some embed checkers
      // treat even "frame-ancestors *" as a restriction, so the header is simply omitted.
      { source: "/play/:path*", headers: common },
      { source: "/embed/:path*", headers: common },
      { source: "/screen/:path*", headers: common },
      // Control surfaces must not be framed (clickjacking).
      {
        source: "/((?!play|embed|screen|_next).*)",
        headers: [
          ...common,
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};

export default nextConfig;
