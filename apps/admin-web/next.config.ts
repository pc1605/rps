import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Production image (apps/admin-web/Dockerfile): a self-contained server with only the files it needs.
  output: "standalone",
  outputFileTracingRoot: path.join(__dirname, "../.."),
  turbopack: {
    root: path.join(__dirname, "../.."),
  },
  transpilePackages: ["@rps/shared"],
  // No next/image anywhere (photos are signed API URLs in plain <img>). Off, so the image optimizer — the
  // source of most of Next's critical advisories — does nothing; Caddy also refuses /_next/image.
  images: { unoptimized: true },
};

export default nextConfig;
