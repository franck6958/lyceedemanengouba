const MAX_LENGTH = 10_000;
const MAX_PER_MINUTE = 30;
let minute = 0;
let written = 0;

/** Where it happened, without what may follow: codes, signed addresses, names. */
const place = (address: unknown) => {
  try {
    const { protocol, host, pathname } = new URL(String(address));
    if (!host) return protocol;
    return host + pathname.split("/").slice(0, 3).join("/");
  } catch {
    return String(address ?? "").replace(/[^\w-]/g, "").slice(0, 30);
  }
};

/** What a browser found against the rules of the pages (next.config.ts). Open
 *  to all, like the pages: a line in the server's log, a few times a minute. */
export async function POST(request: Request) {
  const body = await request.text();
  if (body.length > MAX_LENGTH) return new Response(null, { status: 413 });
  const now = Math.floor(Date.now() / 60_000);
  if (now !== minute) [minute, written] = [now, 0];
  if (written < MAX_PER_MINUTE) {
    try {
      const report = JSON.parse(body)?.["csp-report"];
      // zod tries eval once on each page and does without it when refused.
      if (report && report["blocked-uri"] !== "eval") {
        written++;
        console.warn("[csp]", {
          rule: String(report["effective-directive"] ?? report["violated-directive"])
            .replace(/[^\w -]/g, "").slice(0, 40),
          blocked: place(report["blocked-uri"]),
          page: place(report["document-uri"]),
        });
      }
    } catch {
      // Not a report: nothing to keep.
    }
  }
  return new Response(null, { status: 204 });
}
