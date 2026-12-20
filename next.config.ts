import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  compress: true,
  // The default clip pack is read from disk at runtime, so it must be bundled with the clip routes.
  outputFileTracingIncludes: { "/api/clips/**": ["./private-clips/**"] },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          // Camera and mic only for our own origin.
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self)" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
