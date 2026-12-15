import type { NextConfig } from "next";

// Every LifeLedger page shows the signed-in user's own data, so pages render per request
// (no static prerendering / cacheComponents).
const nextConfig: NextConfig = {
  // Development only: let a browser on 127.0.0.1 (the in-app preview) load the dev scripts and live reload;
  // without it Next 16 blocks them and buttons on the page never start working. *.localhost (e.g. guest.localhost)
  // is a second address with its own cookies, handy for viewing the homepage logged out. No effect on production.
  allowedDevOrigins: ["127.0.0.1", "*.localhost"],
  // Basic browser protections on every response: no other site may show our pages in a frame (clickjacking),
  // no guessing of file types, only our own origin is sent as the referrer to other sites, and the microphone
  // (voice input in the AI chat) is the only device feature our pages may ask for.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self)" },
        ],
      },
    ];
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
