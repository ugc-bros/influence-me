import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Read at request time, so the build cannot find them by itself.
  outputFileTracingIncludes: {
    "/api/v1/terms": ["./legal/*.md"],
    "/api/v1/candidacies/*/accept": ["./legal/*.md"],
  },
  turbopack: {
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
      },
    },
  },
  env: {
    AMPLIFY_BACKEND_URL: process.env.AMPLIFY_BACKEND_URL ?? "",
    AMPLIFY_BACKEND_PUBLISHABLE_KEY:
      process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? "",
  },
  async redirects() {
    return [
      // The old text-only reviewer demo was replaced by the visual demo.
      { source: "/deliverables", destination: "/demo/brand", permanent: false },
      // The creator profile is edited where it is created, and there is one brand onboarding.
      { source: "/creator-profile", destination: "/onboarding?role=creator", permanent: false },
      { source: "/brand-onboarding", destination: "/onboarding?role=brand", permanent: false },
      // Brand Studio moved into the Brand Hub.
      { source: "/brand", destination: "/app/brand/campaigns/new", permanent: false },
      { source: "/brand/campaigns", destination: "/app/brand/campaigns", permanent: false },
      { source: "/brand/campaigns/:id", destination: "/app/brand/campaigns/:id", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
