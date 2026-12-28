import "server-only";
import { schoolToday } from "@/lib/attendance";
import type { SessionProfile } from "@/lib/auth/session";
import type { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { nameSelect, userDisplayName } from "@/lib/user-name";

export type Tx = Prisma.TransactionClient;

/** Entries wait for one another, so a busy moment takes longer than usual. */
const PATIENT = { maxWait: 15_000, timeout: 20_000 };

/**
 * Entries of one school are written one after the other, by the lock that the
 * database takes too (migration finance_protection). Taken first, so that two
 * transactions never wait for each other in turn.
 */
export function writeInBook<T>(
  establishmentId: string,
  work: (tx: Tx) => Promise<T>
) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      SELECT pg_advisory_xact_lock(hashtextextended('finance:' || ${establishmentId}, 0))`;
    return work(tx);
  }, PATIENT);
}

/** "REC-2026-000001". Given back if the transaction fails: none is skipped. */
export async function nextNumber(
  tx: Tx,
  establishmentId: string,
  series: "REC" | "ANN" | "DEP" | "MVT"
) {
  const year = Number(schoolToday().slice(0, 4));
  const [{ last }] = await tx.$queryRaw<{ last: number }[]>`
    INSERT INTO "FinanceCounter" ("establishmentId", "series", "year", "last")
    VALUES (${establishmentId}, ${series}, ${year}, 1)
    ON CONFLICT ("establishmentId", "series", "year")
    DO UPDATE SET "last" = "FinanceCounter"."last" + 1
    RETURNING "last"`;
  return `${series}-${year}-${String(last).padStart(6, "0")}`;
}

/** Today, or the day after the last closing when today is closed already. */
export async function openDay(tx: Tx, establishmentId: string) {
  const today = new Date(schoolToday());
  const closing = await tx.cashClosing.findFirst({
    where: { establishmentId, day: { gte: today } },
    orderBy: { day: "desc" },
    select: { day: true },
  });
  if (!closing) return today;
  const next = new Date(closing.day);
  next.setUTCDate(next.getUTCDate() + 1);
  return next;
}

/** Who writes, by name: kept in the entry, whatever becomes of the account. */
export async function actorName(tx: Tx, profile: SessionProfile) {
  const user = await tx.user.findUnique({
    where: { id: profile.id },
    select: nameSelect,
  });
  return user ? userDisplayName(user) : (profile.email ?? "—");
}

const CODES = [
  "finance_day_closed",
  "finance_already_asked",
  "finance_self_approval",
  "finance_immutable",
  "finance_needs_approval",
  "finance_invalid",
] as const;

/** The rule of the database that refused an entry, if it is one. */
export function financeError(error: unknown) {
  if (!(error instanceof Error)) return null;
  const text = JSON.stringify(error, Object.getOwnPropertyNames(error));
  return CODES.find((code) => text.includes(code)) ?? null;
}

/** What a caller answers when the database refused; anything else is a fault. */
export function refusal(error: unknown) {
  const code = financeError(error);
  if (code) return { error: code };
  throw error;
}
