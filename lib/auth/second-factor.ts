import "server-only";
import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
  randomInt,
} from "node:crypto";
import { cookies } from "next/headers";
import { decode, encode } from "next-auth/jwt";
import { keyedHash } from "@/lib/auth/keyed-hash";
import { newSecret, stepOf } from "@/lib/auth/totp";
import type { UserRole } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";

const RECOVERY_CODES = 10;

/** Families have no second step: many share a phone, or have none. */
export const mayHaveSecondFactor = (role: UserRole) =>
  role !== "eleve" && role !== "parent";

/** Accounts that open the whole school: reminded until it is on. */
export const shouldHaveSecondFactor = (role: UserRole) =>
  ["super_admin", "direction", "censeur", "intendant"].includes(role);

// The key of the application is kept encrypted: a copy of the database is not
// enough to make codes. Changing AUTH_SECRET turns every second step unusable.
const boxKey = () =>
  Buffer.from(hkdfSync("sha256", process.env.AUTH_SECRET!, "", "second-factor", 32));

function seal(text: string, userId: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", boxKey(), iv).setAAD(Buffer.from(userId));
  const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
}

function unseal(sealed: string, userId: string): string | null {
  try {
    const raw = Buffer.from(sealed, "base64url");
    const box = createDecipheriv("aes-256-gcm", boxKey(), raw.subarray(0, 12))
      .setAAD(Buffer.from(userId))
      .setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([box.update(raw.subarray(28)), box.final()]).toString("utf8");
  } catch (error) {
    console.error("[second-factor] key not readable: was AUTH_SECRET changed?", error);
    return null;
  }
}

/** A new key, waiting for a first code. Null when the second step is on. */
export async function prepareSecondFactor(userId: string): Promise<string | null> {
  const secret = newSecret();
  const sealed = seal(secret, userId);
  await prisma.secondFactor.createMany({
    data: { userId, secret: sealed },
    skipDuplicates: true,
  });
  const { count } = await prisma.secondFactor.updateMany({
    where: { userId, enabledAt: null },
    data: { secret: sealed },
  });
  return count > 0 ? secret : null;
}

// No letter or digit that looks like another.
const LETTERS = "abcdefghjkmnpqrstuvwxyz23456789";
const newRecoveryCode = () =>
  Array.from({ length: 12 }, (_, i) =>
    (i && i % 4 === 0 ? "-" : "") + LETTERS[randomInt(LETTERS.length)]
  ).join("");
const recoveryHash = (userId: string, code: string) =>
  keyedHash("recovery-code", userId, code.toLowerCase().replace(/[^a-z0-9]/g, ""));

/** Turns it on with a first code from the phone. The recovery codes are shown
 *  this once: only their hashes are kept. */
export async function enableSecondFactor(userId: string, code: string): Promise<string[] | null> {
  const factor = await prisma.secondFactor.findUnique({ where: { userId } });
  if (!factor || factor.enabledAt) return null;
  const secret = unseal(factor.secret, userId);
  const step = secret && stepOf(secret, code.replace(/\s/g, ""));
  if (!step) return null;
  const codes = Array.from({ length: RECOVERY_CODES }, newRecoveryCode);
  const done = await prisma.$transaction(async (db) => {
    const { count } = await db.secondFactor.updateMany({
      where: { userId, enabledAt: null, secret: factor.secret },
      data: { enabledAt: new Date(), lastStep: step },
    });
    if (count === 0) return false;
    await db.recoveryCode.deleteMany({ where: { userId } });
    await db.recoveryCode.createMany({
      data: codes.map((c) => ({ userId, codeHash: recoveryHash(userId, c) })),
    });
    return true;
  });
  return done ? codes : null;
}

/** A code from the phone, or a recovery code. Each works once. */
export async function takeSecondFactor(
  userId: string,
  code: string
): Promise<"phone" | "recovery" | null> {
  if (code.length > 40) return null;
  const digits = code.replace(/\s/g, "");
  if (/^\d{6}$/.test(digits)) {
    const factor = await prisma.secondFactor.findUnique({ where: { userId } });
    const secret = factor?.enabledAt && unseal(factor.secret, userId);
    const step = secret && stepOf(secret, digits);
    if (!step) return null;
    const { count } = await prisma.secondFactor.updateMany({
      where: { userId, lastStep: { lt: step } },
      data: { lastStep: step },
    });
    return count > 0 ? "phone" : null;
  }
  const { count } = await prisma.recoveryCode.deleteMany({
    where: { userId, codeHash: recoveryHash(userId, code) },
  });
  return count > 0 ? "recovery" : null;
}

export async function deleteSecondFactor(userId: string): Promise<boolean> {
  const [, { count }] = await prisma.$transaction([
    prisma.recoveryCode.deleteMany({ where: { userId } }),
    prisma.secondFactor.deleteMany({ where: { userId } }),
  ]);
  return count > 0;
}

/** Someone Google has recognised, who still has to give the code. */
const COOKIE = "second-step";
const MAX_AGE = 10 * 60;

export async function rememberSecondStep(userId: string) {
  const value = await encode({
    token: { sub: userId },
    secret: process.env.AUTH_SECRET!,
    salt: COOKIE,
    maxAge: MAX_AGE,
  });
  (await cookies()).set(COOKIE, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function readSecondStep(): Promise<string | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const read = await decode({ token, secret: process.env.AUTH_SECRET!, salt: COOKIE })
    .catch(() => null);
  return read?.sub ?? null;
}

export async function forgetSecondStep() {
  (await cookies()).delete(COOKIE);
}
