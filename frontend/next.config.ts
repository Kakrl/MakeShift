import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  output: process.env.MAKESHIFT_STANDALONE === "1" ? "standalone" : undefined,
  turbopack: {
    // Verification pages import browser-only helpers from tests/frontend.
    root: path.resolve(__dirname, ".."),
  },
  async redirects() {
    return [
      { source: "/documentation", destination: "/tutorial", permanent: true },
      // Calibration happens on Home now (#312).
      { source: "/calibration", destination: "/", permanent: true },
    ];
  },
};

export default nextConfig;
