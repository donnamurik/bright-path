import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Sessions are added, moved and cancelled on the Schedule (folded in Nov 24); old links forward there
  async redirects() {
    return [{ source: "/admin/sessions", destination: "/schedule", permanent: true }];
  },
  // Security headers, on every page: the app can't be shown inside another
  // site (no clickjacking), browsers don't guess file types, other sites aren't told which page a
  // link came from, the camera, microphone and location are off (the app never uses them), and
  // browsers keep to https
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
    ];
  },
  partialPrefetching: true,
  experimental: {
    serverActions: {
      // Community photos are up to 4 MB (PHOTO_MAX_BYTES in src/lib/photos.ts).
      // Vercel accepts at most 4.5 MB per request, so this can't go higher there.
      bodySizeLimit: "4.5mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
