import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    root: __dirname,
  },
  async redirects() {
    return [{ source: "/documentation", destination: "/tutorial", permanent: true }];
  },
};

export default nextConfig;
