import "server-only";
import { keyedHash, sameHash } from "@/lib/auth/keyed-hash";
import { SITE_URL } from "@/lib/school";

/**
 * The QR code printed on an official document. Its address is signed, so only
 * the school's server can make one, and the page it opens shows what the
 * school's own records say.
 */
const KINDS = { r: "receipt", b: "reportCard", c: "certificate" } as const;
type Letter = keyof typeof KINDS;

/** 84 bits, as on the school cards. */
const SIGNATURE = 14;
const sign = (body: string) =>
  keyedHash("document", body).slice(0, SIGNATURE);

const url = (letter: Letter, ...parts: string[]) => {
  const body = letter + parts.join("~");
  return `${SITE_URL}/v/${body}~${sign(body)}`;
};

export const receiptUrl = (paymentId: string) => url("r", paymentId);
export const reportCardUrl = (enrollmentId: string, termId: string) =>
  url("b", enrollmentId, termId);
/** `day` is YYYY-MM-DD: the day the certificate was issued. */
export const certificateUrl = (enrollmentId: string, day: string) =>
  url("c", enrollmentId, day);

export function readDocumentToken(raw: string) {
  const token = raw.replace(/%7E/gi, "~");
  if (!/^[rbc][\w~-]{15,160}$/.test(token)) return null;
  const cut = token.lastIndexOf("~");
  if (cut < 0) return null;
  const body = token.slice(0, cut);
  if (!sameHash(token.slice(cut + 1), sign(body))) return null;
  return {
    kind: KINDS[body[0] as Letter],
    parts: body.slice(1).split("~"),
  };
}
