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
      // Audience screens may be embedded in Slides/PowerPoint/other sites.
      { source: "/play/:path*", headers: [...common, { key: "Content-Security-Policy", value: "frame-ancestors *" }] },
      { source: "/embed/:path*", headers: [...common, { key: "Content-Security-Policy", value: "frame-ancestors *" }] },
      // Control surfaces must not be framed (clickjacking).
      {
        source: "/((?!play|embed|_next).*)",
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
