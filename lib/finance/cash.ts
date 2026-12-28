import "server-only";
import { schoolToday } from "@/lib/attendance";
import { logAudit } from "@/lib/audit";
import type { SessionProfile } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import type {
  BalancesValues,
  ClosingValues,
  TransferValues,
} from "@/lib/validation/finance";
import { getBalances } from "./book";
import {
  actorName,
  nextNumber,
  refusal,
  type Tx,
  writeInBook,
} from "./ledger";

// Rights are checked by the caller; the rules of the entries, here and again in
// the database (migrations finance_protection and cash_book).

/** The day and the year of an entry made now, unless today is closed. */
async function openToday(tx: Tx, establishmentId: string) {
  const day = new Date(schoolToday());
  const [closed, year] = await Promise.all([
    tx.cashClosing.count({ where: { establishmentId, day: { gte: day } } }),
    tx.schoolYear.findFirst({
      where: { establishmentId, isCurrent: true },
      select: { id: true },
    }),
  ]);
  if (closed > 0) return { error: "finance_day_closed" as const };
  if (!year) return { error: "no_year" as const };
  return { day, schoolYearId: year.id };
}

type Movement = {
  kind: "deposit" | "withdrawal" | "adjustment";
  cash: number;
  bank: number;
  reason: string;
  reference: string | null;
  requestKey: string;
};

async function writeMovement(
  tx: Tx,
  profile: SessionProfile,
  open: { day: Date; schoolYearId: string },
  movement: Movement
) {
  const { establishmentId } = profile;
  const { id, number } = await tx.cashMovement.create({
    data: {
      ...movement,
      ...open,
      establishmentId,
      number: await nextNumber(tx, establishmentId, "MVT"),
      recordedByUserId: profile.id,
      recordedByName: await actorName(tx, profile),
    },
    select: { id: true, number: true },
  });
  const { kind, cash, bank, reason } = movement;
  await logAudit(profile, "create", "cash_movement", id, { number, kind, cash, bank, reason }, tx);
  return { success: true as const, number };
}

/** Cash taken to the bank, or taken out of it: never more than there is. */
export async function recordTransfer(
  profile: SessionProfile,
  values: TransferValues
) {
  const { establishmentId } = profile;
  try {
    return await writeInBook(establishmentId, async (tx) => {
      const sign = values.kind === "deposit" ? -1 : 1;
      const cash = sign * values.amount;
      const known = await tx.cashMovement.findUnique({
        where: { requestKey: values.request_key },
      });
      if (known) {
        return known.establishmentId === establishmentId &&
          known.kind === values.kind &&
          known.cash === cash
          ? { success: true as const, number: known.number }
          : { error: "invalid" as const };
      }
      const open = await openToday(tx, establishmentId);
      if ("error" in open) return { error: open.error! };
      const balances = await getBalances(establishmentId, undefined, tx);
      const available = values.kind === "deposit" ? balances.cash : balances.bank;
      if (values.amount > available) {
        return { error: "not_enough" as const, available };
      }
      return writeMovement(tx, profile, open, {
        kind: values.kind,
        cash,
        bank: -cash,
        reason: values.reason,
        reference: values.reference,
        requestKey: values.request_key,
      });
    });
  } catch (error) {
    return refusal(error);
  }
}

/** The administration says what there really is: the difference is an entry of
 *  its own, and those before it stay as they are. */
export async function setBalances(
  profile: SessionProfile,
  values: BalancesValues
) {
  const { establishmentId } = profile;
  try {
    return await writeInBook(establishmentId, async (tx) => {
      const known = await tx.cashMovement.findUnique({
        where: { requestKey: values.request_key },
      });
      if (known) {
        return known.establishmentId === establishmentId
          ? { success: true as const, number: known.number }
          : { error: "invalid" as const };
      }
      const open = await openToday(tx, establishmentId);
      if ("error" in open) return { error: open.error! };
      const now = await getBalances(establishmentId, undefined, tx);
      if (now.cash !== values.seen_cash || now.bank !== values.seen_bank) {
        return { error: "changed" as const };
      }
      const cash = values.cash - now.cash;
      const bank = values.bank - now.bank;
      if (cash === 0 && bank === 0) return { error: "same" as const };
      return writeMovement(tx, profile, open, {
        kind: "adjustment",
        cash,
        bank,
        reason: values.reason,
        reference: null,
        requestKey: values.request_key,
      });
    });
  } catch (error) {
    return refusal(error);
  }
}

/** Last day with an entry, closings left aside. */
async function lastEntryDay(tx: Pick<Tx, "payment" | "expense" | "cashMovement">, establishmentId: string) {
  const [payment, expense, movement] = await Promise.all([
    tx.payment.aggregate({ where: { establishmentId }, _max: { cashDay: true } }),
    tx.expense.aggregate({ where: { establishmentId }, _max: { cashDay: true } }),
    tx.cashMovement.aggregate({ where: { establishmentId }, _max: { day: true } }),
  ]);
  const days = [payment._max.cashDay, expense._max.cashDay, movement._max.day]
    .flatMap((d) => (d ? [d.toISOString().slice(0, 10)] : []))
    .sort();
  return days.at(-1) ?? null;
}

/**
 * The days that can be closed now: today, or the last day with entries when it
 * was forgotten and nothing has moved since, so that what is counted now is
 * what there was that evening. Closing a day closes those before it.
 */
async function closableDays(tx: Tx | typeof prisma, establishmentId: string) {
  const today = schoolToday();
  const [closing, entry] = await Promise.all([
    tx.cashClosing.findFirst({
      where: { establishmentId },
      orderBy: { day: "desc" },
      select: { day: true },
    }),
    lastEntryDay(tx, establishmentId),
  ]);
  const closed = closing?.day.toISOString().slice(0, 10) ?? "";
  if (closed >= today) return [];
  return entry && entry < today && entry > closed ? [today, entry] : [today];
}

/** Ends a day: from then on, nothing more is written on it nor before it. */
export async function closeDay(profile: SessionProfile, values: ClosingValues) {
  const { establishmentId } = profile;
  try {
    return await writeInBook(establishmentId, async (tx) => {
      const days = await closableDays(tx, establishmentId);
      if (days.length === 0) return { error: "finance_day_closed" as const };
      if (!days.includes(values.day)) return { error: "invalid" as const };
      const { cash, bank } = await getBalances(establishmentId, undefined, tx);
      // Something was recorded after the cash was counted.
      if (cash !== values.expected) return { error: "changed" as const };
      const gap = values.counted - cash;
      if (gap !== 0 && !values.note) return { error: "note_needed" as const };
      const closing = await tx.cashClosing.create({
        data: {
          establishmentId,
          day: new Date(values.day),
          expectedCash: cash,
          countedCash: values.counted,
          expectedBank: bank,
          note: values.note || null,
          closedByUserId: profile.id,
          closedByName: await actorName(tx, profile),
        },
      });
      await logAudit(
        profile,
        "close",
        "cash_day",
        closing.id,
        {
          day: values.day,
          expected: cash,
          counted: values.counted,
          gap,
          bank,
          ...(values.note ? { note: values.note } : {}),
        },
        tx
      );
      return { success: true as const, gap };
    });
  } catch (error) {
    return refusal(error);
  }
}

const CLOSINGS = 30;

/** What the page of the cash box shows. */
export async function getCashState(establishmentId: string) {
  const [balances, days, closings] = await Promise.all([
    getBalances(establishmentId),
    closableDays(prisma, establishmentId),
    prisma.cashClosing.findMany({
      where: { establishmentId },
      orderBy: { day: "desc" },
      take: CLOSINGS,
    }),
  ]);
  return { balances, days, closings };
}
