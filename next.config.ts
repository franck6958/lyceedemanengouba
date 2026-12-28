import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const captcha = "https://challenges.cloudflare.com";

/**
 * What the pages may load. Only watched for now: browsers report what would be
 * refused to /api/csp-report, and block nothing. Once the log stays empty, the
 * header can become Content-Security-Policy, except on the PDF files: some
 * browsers draw them with a plug-in that object-src refuses.
 */
const watchedPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${captcha}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' data: blob:",
  `connect-src 'self' ${captcha}`,
  `frame-src 'self' ${captcha}`,
  "worker-src 'self' blob:",
  "form-action 'self' https://accounts.google.com",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "report-uri /api/csp-report",
].join("; ");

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
        // Not on /api: the files people send have a stricter policy of their
        // own (lib/file-headers.ts), which this one would replace.
        source: "/((?!api/).*)",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "base-uri 'self'; frame-ancestors 'none'",
          },
          { key: "Content-Security-Policy-Report-Only", value: watchedPolicy },
        ],
      },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            // Cards and pages are scanned, grades dictated, presence located.
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(self), geolocation=(self), payment=(), usb=()",
          },
          { key: "Strict-Transport-Security", value: "max-age=63072000" },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
