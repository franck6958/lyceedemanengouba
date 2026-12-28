import { z } from "zod";

/** The push services of the browsers: Chrome, Edge, Firefox and Safari, and
 *  those built on them. */
const SERVICES = [
  "googleapis.com",
  "google.com",
  "push.services.mozilla.com",
  "notify.windows.com",
  "push.apple.com",
];

/** The site's server writes to this address: it must not be made to call any
 *  other one. */
function isPushService(endpoint: string): boolean {
  if (!URL.canParse(endpoint)) return false;
  const { protocol, hostname, port, username } = new URL(endpoint);
  return (
    protocol === "https:" &&
    port === "" &&
    username === "" &&
    SERVICES.some((s) => hostname === s || hostname.endsWith(`.${s}`))
  );
}

export const pushSubscriptionSchema = z.object({
  endpoint: z.string().max(2000).refine(isPushService),
  keys: z.object({
    p256dh: z.string().min(1).max(200),
    auth: z.string().min(1).max(100),
  }),
});
