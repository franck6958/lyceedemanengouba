import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Read from the disk when a roll of honour is drawn.
  outputFileTracingIncludes: { "/**": ["./assets/fonts/*.ttf"] },
  // Bundling it fails: a part of it that is never used names an optional package.
  serverExternalPackages: ["exceljs"],
  experimental: {
    // forbidden(): a real 403 for pages and actions (lib/auth/session.ts).
    authInterrupts: true,
    // Going back to a page seen in the last 30 seconds is immediate. Any change
    // made by the user clears this cache (revalidatePath).
    staleTimes: { dynamic: 30 },
  },
  async redirects() {
    return [
      {
        // One address for everyone: signing in with Google and the anti-robot
        // check only accept the official one ("du", not "de"). API routes (payment callbacks), build
        // assets and the service worker must keep answering on the old one.
        source: "/:path((?!api/|_next/|sw\\.js$).*)",
        has: [{ type: "host", value: "(?:edubiobala|lyceedemanengouba)\\.vercel\\.app" }],
        destination: "https://lyceedumanengouba.vercel.app/:path",
        permanent: true,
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
