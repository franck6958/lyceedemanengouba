import "server-only";
import { keyedHash, sameHash } from "@/lib/auth/keyed-hash";
import { SITE_URL } from "@/lib/school";

/** 84 bits: cannot be guessed, and keeps the QR code easy to scan. */
const SIGNATURE = 14;

/** Only the school's server can compute it. A card is good for one year. */
const sign = (studentId: string, yearId: string) =>
  keyedHash("school-card", studentId, yearId).slice(0, SIGNATURE);

/** What the QR code of a card opens. */
export const cardUrl = (studentId: string, yearId: string) =>
  `${SITE_URL}/c/${studentId}${sign(studentId, yearId)}`;

export function readCardToken(token: string) {
  if (!/^[\w-]{15,80}$/.test(token)) return null;
  const studentId = token.slice(0, -SIGNATURE);
  const signature = token.slice(-SIGNATURE);
  return {
    studentId,
    isFor: (yearId: string) => sameHash(signature, sign(studentId, yearId)),
  };
}
