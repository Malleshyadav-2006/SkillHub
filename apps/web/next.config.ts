import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  outputFileTracingRoot: path.join(__dirname, "../../"),
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.externals = Array.isArray(config.externals)
        ? [...config.externals, "cloudflare:workers"]
        : [config.externals, "cloudflare:workers"].filter(Boolean);
    }
    return config;
  },
};

export default nextConfig;
