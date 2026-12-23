import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const nextConfig: NextConfig = {
  async redirects() {
    return [
      {
        // The site moved to a new address. API routes (payment callbacks), build
        // assets and the service worker must keep answering on the old one.
        source: "/:path((?!api/|_next/|sw\\.js$).*)",
        has: [{ type: "host", value: "edubiobala\\.vercel\\.app" }],
        destination: "https://lyceedumanengouba.vercel.app/:path",
        permanent: false,
      },
    ];
  },
  async headers() {
    return [
      {
        // Never cache the service worker so clients pick up updates promptly.
        source: "/sw.js",
        headers: [
          {
            key: "Content-Type",
            value: "application/javascript; charset=utf-8",
          },
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
