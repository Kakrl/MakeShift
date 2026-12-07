import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: process.env.MAKESHIFT_STANDALONE === "1" ? "standalone" : undefined,
  turbopack: {
    root: __dirname,
  },
  async redirects() {
    return [{ source: "/documentation", destination: "/tutorial", permanent: true }];
  },
};

export default nextConfig;
