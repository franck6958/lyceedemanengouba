import "server-only";
import { randomBytes, randomInt } from "crypto";
import bcrypt from "bcryptjs";
import { keyedHash, requestSource, sameHash } from "@/lib/auth/keyed-hash";
import { prisma } from "@/lib/prisma";
import {
  CODE_MINUTES,
  MAX_CODE_ATTEMPTS,
  RESEND_SECONDS,
} from "@/lib/validation/password-reset";

const HOUR = 3_600_000;
const MAX_CODES_PER_HOUR = 5;
// Generous enough for a school's shared connection.
const MAX_PER_SOURCE = 20;

const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000);

/**
 * Prepares a code for this address. The answer is the same whether or not an
 * account exists; `mail` is only set when there is someone to write to.
 */
export async function createResetCode(address: string) {
  const email = address.trim().toLowerCase();
  const emailHash = keyedHash("reset-email", email);
  const lastHour = { gt: new Date(Date.now() - HOUR) };
  const sourceHash = await requestSource();

  const [recent, fromSource, user] = await Promise.all([
    prisma.passwordReset.findMany({
      where: { emailHash, createdAt: lastHour },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    }),
    sourceHash
      ? prisma.passwordReset.count({
          where: { sourceHash, createdAt: lastHour },
        })
      : 0,
    prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true, email: true, preferredLocale: true },
    }),
  ]);
  if (recent[0]) {
    const age = Math.floor((Date.now() - recent[0].createdAt.getTime()) / 1000);
    if (age < RESEND_SECONDS) {
      return { error: "wait" as const, seconds: RESEND_SECONDS - age };
    }
  }
  if (recent.length >= MAX_CODES_PER_HOUR || fromSource >= MAX_PER_SOURCE) {
    return { error: "too_many" as const };
  }

  const code = String(randomInt(1_000_000)).padStart(6, "0");
  const [, , reset] = await prisma.$transaction([
    prisma.passwordReset.deleteMany({
      where: { createdAt: { lt: new Date(Date.now() - 24 * HOUR) } },
    }),
    // Only the latest code works.
    prisma.passwordReset.updateMany({
      where: { emailHash, expiresAt: { gt: new Date() } },
      data: { expiresAt: new Date() },
    }),
    prisma.passwordReset.create({
      data: {
        emailHash,
        userId: user?.id,
        codeHash: keyedHash("reset-code", emailHash, code),
        expiresAt: inMinutes(CODE_MINUTES),
        sourceHash,
      },
      select: { id: true },
    }),
  ]);
  return {
    id: reset.id,
    mail: user?.email
      ? { to: user.email, code, locale: user.preferredLocale }
      : null,
  };
}

/** Exchanges a right code for the one-time token that sets the password. */
export async function checkResetCode(id: string, code: string) {
  // Counted before comparing, so that parallel guesses can't exceed the limit.
  const { count } = await prisma.passwordReset.updateMany({
    where: {
      id,
      verifiedAt: null,
      attempts: { lt: MAX_CODE_ATTEMPTS },
      expiresAt: { gt: new Date() },
    },
    data: { attempts: { increment: 1 } },
  });
  if (count === 0) return { error: "expired" as const };

  const reset = await prisma.passwordReset.findUniqueOrThrow({ where: { id } });
  const right =
    sameHash(reset.codeHash, keyedHash("reset-code", reset.emailHash, code)) &&
    reset.userId !== null;
  if (!right) {
    const left = MAX_CODE_ATTEMPTS - reset.attempts;
    return left > 0
      ? { error: "wrong" as const, left }
      : { error: "blocked" as const };
  }

  const token = randomBytes(32).toString("base64url");
  const used = await prisma.passwordReset.updateMany({
    where: { id, verifiedAt: null },
    data: {
      verifiedAt: new Date(),
      tokenHash: keyedHash("reset-token", token),
      expiresAt: inMinutes(CODE_MINUTES),
    },
  });
  return used.count === 1 ? { token } : { error: "expired" as const };
}

/** Sets the password. Every open session of the account ends with the old one. */
export async function applyNewPassword(token: string, password: string) {
  const passwordHash = await bcrypt.hash(password, 12);
  const tokenHash = keyedHash("reset-token", token);
  return prisma.$transaction(async (db) => {
    const reset = await db.passwordReset.findFirst({
      where: { tokenHash, expiresAt: { gt: new Date() } },
      select: { id: true, userId: true },
    });
    if (!reset?.userId) return null;
    const { count } = await db.passwordReset.updateMany({
      where: { id: reset.id, tokenHash },
      data: { tokenHash: null },
    });
    if (count === 0) return null;
    const user = await db.user.update({
      where: { id: reset.userId },
      data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
      select: {
        id: true,
        email: true,
        establishmentId: true,
        preferredLocale: true,
      },
    });
    await db.auditLog.create({
      data: {
        establishmentId: user.establishmentId,
        actorUserId: user.id,
        action: "reset_password",
        entityType: "user_password",
        entityId: user.id,
        metadata: { by: "email_code" },
      },
    });
    return user;
  });
}
