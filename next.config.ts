import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default function createNextConfig(phase: string): NextConfig {
  const isDev = phase === PHASE_DEVELOPMENT_SERVER;
  return {
    distDir: process.env.NEXT_DIST_DIR || (isDev ? ".next-dev" : ".next"),
    reactStrictMode: true,
    devIndicators: false,
    images: {
      remotePatterns: [
        {
          protocol: "https",
          hostname: "**",
        },
      ],
    },
    eslint: {
      ignoreDuringBuilds: true,
    },
    async headers() {
      return [
        {
          source: "/api/:path*",
          headers: [
            {
              key: "Cache-Control",
              value: "no-store, no-cache, must-revalidate, proxy-revalidate",
            },
            { key: "Pragma", value: "no-cache" },
            { key: "Expires", value: "0" },
            { key: "Surrogate-Control", value: "no-store" },
          ],
        },
      ];
    },
  };
}
