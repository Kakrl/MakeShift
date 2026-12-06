import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  turbopack: {
    // Verification pages import browser-only helpers from tests/frontend.
    root: path.resolve(__dirname, ".."),
  },
};

export default nextConfig;
