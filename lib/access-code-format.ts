/** Without 0, 1, I and O, that are mistaken for one another on paper. */
export const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 8;

/** As typed: in any case, with or without the dash. */
export const normalizeCode = (text: string) =>
  text.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** As printed: K7MP-4XQR */
export const showCode = (code: string) =>
  `${code.slice(0, CODE_LENGTH / 2)}-${code.slice(CODE_LENGTH / 2)}`;

/** Last nine digits, so that +237 6… and 6… are the same number. */
export function phoneKey(phone: string | null | undefined): string | null {
  const digits = (phone ?? "").replace(/\D/g, "").slice(-9);
  return digits.length === 9 ? digits : null;
}

export type AccessKind = "pupil" | "parent";

/** What follows "#" in the address of a coupon's QR code. Browsers do not send
 *  that part, so that the code is in no server's log. */
export const couponHash = (kind: AccessKind, matricule: string, code: string) =>
  new URLSearchParams({ k: kind, m: matricule, c: code }).toString();

export function readCouponHash(hash: string) {
  const given = new URLSearchParams(hash.replace(/^#/, ""));
  const matricule = given.get("m");
  const code = given.get("c");
  if (!matricule || !code) return null;
  return {
    kind: (given.get("k") === "parent" ? "parent" : "pupil") as AccessKind,
    matricule: matricule.slice(0, 40),
    code: code.slice(0, 20),
  };
}
