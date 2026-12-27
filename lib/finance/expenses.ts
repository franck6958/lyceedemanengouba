import "server-only";
import { schoolToday } from "@/lib/attendance";
import { logAudit } from "@/lib/audit";
import type { SessionProfile } from "@/lib/auth/session";
import type { Prisma } from "@/lib/generated/prisma/client";
import { addMonths } from "@/lib/month";
import { PAGE_SIZE } from "@/lib/page-size";
import { prisma } from "@/lib/prisma";
import type { DecisionValues, ExpenseRequest } from "@/lib/validation/finance";
import type { Category, ExpenseStatus } from "./categories";
import {
  actorName,
  nextNumber,
  openDay,
  refusal,
  writeInBook,
} from "./ledger";
import type { Proof } from "./proof";

// Rights are checked by the caller; the rules of the entries, here and again in
// the database (migration finance_protection).

/** What a list of expenses shows: never the content of the proof. */
export const expenseSelect = {
  id: true,
  number: true,
  category: true,
  beneficiary: true,
  reason: true,
  amount: true,
  method: true,
  reference: true,
  status: true,
  createdAt: true,
  proofId: true,
  recordedByUserId: true,
  recordedByName: true,
  decidedByName: true,
  decidedAt: true,
  decisionNote: true,
  /** On the row that cancels. */
  reverses: { select: { number: true } },
  /** On the row that is cancelled. */
  reversedBy: { select: { number: true } },
  cancellations: { where: { status: "pending" }, select: { id: true } },
} satisfies Prisma.ExpenseSelect;
export type ExpenseItem = Prisma.ExpenseGetPayload<{ select: typeof expenseSelect }>;

export type RecordedExpense = {
  id: string;
  number: string;
  /** Above the threshold, it waits for the administration. */
  status: ExpenseStatus;
  /** Sent twice: nothing was written the second time. */
  repeated: boolean;
};

/**
 * Records an expense as of now, with its proof: its date is not asked for. Up
 * to the threshold it is valid at once; above it, or when the school has not
 * set one, it waits for the administration and is not in the book yet.
 */
export async function recordExpense(
  profile: SessionProfile,
  { expense: values, request_key: requestKey, again }: ExpenseRequest,
  proof: Proof
) {
  const { establishmentId } = profile;
  try {
    return await writeInBook(establishmentId, async (tx) => {
      const known = await tx.expense.findUnique({ where: { requestKey } });
      if (known) {
        const same =
          known.establishmentId === establishmentId &&
          known.category === values.category &&
          known.beneficiary === values.beneficiary &&
          known.amount === values.amount &&
          known.method === values.method;
        if (!same) return { error: "invalid" as const };
        return {
          expense: {
            id: known.id,
            number: known.number,
            status: known.status,
            repeated: true,
          } satisfies RecordedExpense,
        };
      }

      const [year, school] = await Promise.all([
        tx.schoolYear.findFirst({
          where: { establishmentId, isCurrent: true },
          select: { id: true },
        }),
        tx.establishment.findUniqueOrThrow({
          where: { id: establishmentId },
          select: { expenseThreshold: true },
        }),
      ]);
      if (!year) return { error: "no_year" as const };

      const today = new Date(schoolToday());
      const closed = await tx.cashClosing.count({
        where: { establishmentId, day: { gte: today } },
      });
      if (closed > 0) return { error: "finance_day_closed" as const };

      if (!again) {
        const similar = await tx.expense.findFirst({
          where: {
            establishmentId,
            beneficiary: { equals: values.beneficiary, mode: "insensitive" },
            amount: values.amount,
            // Midnight in Cameroon, all year round.
            createdAt: { gte: new Date(`${schoolToday()}T00:00:00+01:00`) },
            status: { not: "refused" },
            reversesId: null,
            reversedBy: null,
          },
          select: { number: true },
        });
        if (similar) return { error: "similar" as const, number: similar.number };
      }

      const threshold = school.expenseThreshold;
      const valid = threshold !== null && values.amount <= threshold;
      const { id: proofId } = await tx.expenseProof.create({
        data: { establishmentId, ...proof },
        select: { id: true },
      });
      const expense = await tx.expense.create({
        data: {
          establishmentId,
          schoolYearId: year.id,
          number: await nextNumber(tx, establishmentId, "DEP"),
          category: values.category,
          beneficiary: values.beneficiary,
          reason: values.reason,
          amount: values.amount,
          method: values.method,
          reference: values.reference || null,
          status: valid ? "validated" : "pending",
          cashDay: valid ? today : null,
          requestKey,
          proofId,
          recordedByUserId: profile.id,
          recordedByName: await actorName(tx, profile),
        },
        select: { id: true, number: true, status: true },
      });
      await logAudit(
        profile,
        "create",
        "expense",
        expense.id,
        {
          number: expense.number,
          amount: values.amount,
          category: values.category,
          beneficiary: values.beneficiary,
          status: expense.status,
        },
        tx
      );
      return { expense: { ...expense, repeated: false } satisfies RecordedExpense };
    });
  } catch (error) {
    return refusal(error);
  }
}

/** The administration's answer to an expense above the threshold. It enters the
 *  book on the day of the answer, or the next one when that day is closed. */
export async function decideExpense(
  profile: SessionProfile,
  values: DecisionValues
) {
  const { establishmentId } = profile;
  try {
    return await writeInBook(establishmentId, async (tx) => {
      const expense = await tx.expense.findFirst({
        where: { id: values.request_id, establishmentId },
        select: { id: true, number: true, amount: true, status: true },
      });
      if (!expense) return { error: "not_found" as const };
      if (expense.status !== "pending") return { error: "answered" as const };
      await tx.expense.update({
        where: { id: expense.id },
        data: {
          status: values.accept ? "validated" : "refused",
          cashDay: values.accept ? await openDay(tx, establishmentId) : null,
          decidedByUserId: profile.id,
          decidedByName: await actorName(tx, profile),
          decidedAt: new Date(),
          decisionNote: values.note || null,
        },
      });
      await logAudit(
        profile,
        values.accept ? "accept" : "refuse",
        "expense",
        expense.id,
        {
          number: expense.number,
          amount: expense.amount,
          ...(values.note ? { note: values.note } : {}),
        },
        tx
      );
      return { success: true as const };
    });
  } catch (error) {
    return refusal(error);
  }
}

/** For the expenses to come: those already waiting still need an answer. */
export async function setExpenseThreshold(
  profile: SessionProfile,
  threshold: number | null
) {
  const { establishmentId } = profile;
  return writeInBook(establishmentId, async (tx) => {
    const { expenseThreshold: from } = await tx.establishment.findUniqueOrThrow({
      where: { id: establishmentId },
      select: { expenseThreshold: true },
    });
    if (from === threshold) return { success: true as const };
    await tx.establishment.update({
      where: { id: establishmentId },
      data: { expenseThreshold: threshold },
    });
    await logAudit(
      profile,
      "update",
      "expense_threshold",
      establishmentId,
      { from, to: threshold },
      tx
    );
    return { success: true as const };
  });
}

export type ExpenseFilter = {
  /** "2026-12" */
  month?: string;
  category?: Category;
  status?: ExpenseStatus;
};

/** One page of expenses, newest first, and what the validated ones among all
 *  the matching ones add up to, cancellations taken off. */
export async function getExpenses(
  establishmentId: string,
  { month, category, status }: ExpenseFilter,
  askedPage: number
) {
  const where: Prisma.ExpenseWhereInput = {
    establishmentId,
    category,
    status,
    ...(month && { OR: inMonth(month) }),
  };
  const [total, sum] = await Promise.all([
    prisma.expense.count({ where }),
    prisma.expense.aggregate({
      where: { AND: [where, { status: "validated" }] },
      _sum: { amount: true },
    }),
  ]);
  const page = Math.min(askedPage, Math.max(1, Math.ceil(total / PAGE_SIZE)));
  const items = await prisma.expense.findMany({
    where,
    select: expenseSelect,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });
  return { items, total, page, amount: sum._sum.amount ?? 0 };
}

/** By its day in the book; by the day it was entered when it is not there. */
function inMonth(month: string): Prisma.ExpenseWhereInput[] {
  const between = (time: string) => ({
    gte: new Date(`${month}-01${time}`),
    lt: new Date(`${addMonths(month, 1)}-01${time}`),
  });
  return [
    { cashDay: between("T00:00:00Z") },
    { cashDay: null, createdAt: between("T00:00:00+01:00") },
  ];
}
