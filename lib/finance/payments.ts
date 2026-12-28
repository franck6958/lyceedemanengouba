import "server-only";
import { schoolToday } from "@/lib/attendance";
import { logAudit } from "@/lib/audit";
import type { SessionProfile } from "@/lib/auth/session";
import { computeStudentBalance, IN_FORCE } from "@/lib/fees";
import type { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type {
  PaymentRequest,
  ReductionValues,
} from "@/lib/validation/finance";
import {
  actorName,
  nextNumber,
  openDay,
  refusal,
  type Tx,
  writeInBook,
} from "./ledger";

// Rights are checked by the caller; the rules of the entries, here and again in
// the database.

/** What a list of payments shows. */
export const paymentSelect = {
  id: true,
  amount: true,
  method: true,
  reference: true,
  receiptNumber: true,
  paidAt: true,
  recordedByName: true,
  schoolYear: { select: { id: true, label: true } },
  /** On the row that cancels. */
  reverses: { select: { receiptNumber: true } },
  /** On the row that is cancelled. */
  reversedBy: { select: { receiptNumber: true } },
  cancellations: {
    where: { status: "pending" },
    select: { id: true },
  },
} satisfies Prisma.PaymentSelect;
export type PaymentItem = Prisma.PaymentGetPayload<{
  select: typeof paymentSelect;
}>;

/** A student's payments and cancellations, newest first: those for this year,
 *  and those made since it began for an earlier one. */
export const getStudentPayments = (
  studentId: string,
  year?: { id: string; startDate: Date }
) =>
  prisma.payment.findMany({
    where: {
      studentId,
      ...(year && {
        OR: [{ schoolYearId: year.id }, { cashDay: { gte: year.startDate } }],
      }),
    },
    select: paymentSelect,
    orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
  });

export type RecordedPayment = {
  id: string;
  receiptNumber: string;
  /** Sent twice: nothing was written the second time. */
  repeated: boolean;
};

/**
 * Records a payment as of now: its date is not asked for. Sending the same
 * request again gives back the first receipt.
 */
export async function recordPayment(
  profile: SessionProfile,
  { payment: values, request_key: requestKey, again }: PaymentRequest
) {
  const { establishmentId } = profile;
  try {
    return await writeInBook(establishmentId, async (tx) => {
      const known = await tx.payment.findUnique({ where: { requestKey } });
      if (known) {
        const same =
          known.establishmentId === establishmentId &&
          known.studentId === values.student_id &&
          known.schoolYearId === values.school_year_id &&
          known.amount === values.amount &&
          known.method === values.method;
        if (!same) return { error: "invalid" as const };
        return {
          payment: {
            id: known.id,
            receiptNumber: known.receiptNumber,
            repeated: true,
          } satisfies RecordedPayment,
        };
      }

      // Only for a year in which the student is enrolled.
      const enrolled = await tx.enrollment.count({
        where: {
          studentId: values.student_id,
          schoolYearId: values.school_year_id,
          student: { establishmentId },
          schoolYear: { establishmentId },
        },
      });
      if (enrolled === 0) return { error: "not_enrolled" as const };

      const cashDay = new Date(schoolToday());
      const closed = await tx.cashClosing.count({
        where: { establishmentId, day: { gte: cashDay } },
      });
      if (closed > 0) return { error: "finance_day_closed" as const };

      if (!again) {
        const similar = await tx.payment.findFirst({
          where: {
            studentId: values.student_id,
            schoolYearId: values.school_year_id,
            amount: values.amount,
            cashDay,
            reversesId: null,
            reversedBy: null,
          },
          select: { receiptNumber: true },
        });
        if (similar) {
          return { error: "similar" as const, receiptNumber: similar.receiptNumber };
        }
      }

      const payment = await tx.payment.create({
        data: {
          establishmentId,
          studentId: values.student_id,
          schoolYearId: values.school_year_id,
          amount: values.amount,
          method: values.method,
          reference: values.reference || null,
          receiptNumber: await nextNumber(tx, establishmentId, "REC"),
          cashDay,
          requestKey,
          recordedById: profile.staffId,
          recordedByUserId: profile.id,
          recordedByName: await actorName(tx, profile),
        },
        select: { id: true, receiptNumber: true },
      });
      await logAudit(
        profile,
        "create",
        "payment",
        payment.id,
        {
          receipt: payment.receiptNumber,
          amount: values.amount,
          method: values.method,
        },
        tx
      );
      return { payment: { ...payment, repeated: false } satisfies RecordedPayment };
    });
  } catch (error) {
    return refusal(error);
  }
}

/** A Mobile Money payment confirmed by the operator, at any hour: after the
 *  closing, it belongs to the next day. The caller holds the book. */
export async function recordConfirmedPayment(
  tx: Tx,
  data: {
    establishmentId: string;
    studentId: string;
    schoolYearId: string;
    amount: number;
    reference: string;
  }
) {
  const payment = await tx.payment.create({
    data: {
      ...data,
      method: "mobile_money",
      receiptNumber: await nextNumber(tx, data.establishmentId, "REC"),
      cashDay: await openDay(tx, data.establishmentId),
      recordedByName: "Mobile Money",
    },
    select: { id: true, receiptNumber: true },
  });
  await tx.auditLog.create({
    data: {
      establishmentId: data.establishmentId,
      action: "create",
      entityType: "payment",
      entityId: payment.id,
      metadata: {
        receipt: payment.receiptNumber,
        amount: data.amount,
        method: "mobile_money",
        automatic: true,
      },
    },
  });
  return payment;
}

/** Discounts and exemptions of a student for a year, withdrawn ones included. */
export const getReductions = (studentId: string, schoolYearId: string) =>
  prisma.feeAdjustment.findMany({
    where: { studentId, schoolYearId },
    select: {
      id: true,
      kind: true,
      amount: true,
      reason: true,
      createdAt: true,
      createdByName: true,
      withdrawnAt: true,
    },
    orderBy: { createdAt: "desc" },
  });
export type ReductionItem = Awaited<ReturnType<typeof getReductions>>[number];

/** A discount or an exemption, never above what is left of the fees. */
export async function addReduction(
  profile: SessionProfile,
  values: ReductionValues
) {
  const { establishmentId } = profile;
  // Read before the book is held: this takes connections of its own.
  const { totalDue } = await computeStudentBalance(
    values.student_id,
    values.school_year_id
  );
  return writeInBook(establishmentId, async (tx) => {
    const enrolled = await tx.enrollment.count({
      where: {
        studentId: values.student_id,
        schoolYearId: values.school_year_id,
        student: { establishmentId },
        schoolYear: { establishmentId },
      },
    });
    if (enrolled === 0) return { error: "not_enrolled" as const };
    if (values.amount > totalDue) return { error: "too_much" as const };
    const reduction = await tx.feeAdjustment.create({
      data: {
        establishmentId,
        studentId: values.student_id,
        schoolYearId: values.school_year_id,
        kind: values.kind,
        amount: values.amount,
        reason: values.reason,
        createdByUserId: profile.id,
        createdByName: await actorName(tx, profile),
      },
    });
    await logAudit(
      profile,
      "create",
      "fee_adjustment",
      reduction.id,
      { kind: values.kind, amount: values.amount, reason: values.reason },
      tx
    );
    return { success: true as const };
  });
}

export async function withdrawReduction(profile: SessionProfile, id: string) {
  const { establishmentId } = profile;
  return writeInBook(establishmentId, async (tx) => {
    const { count } = await tx.feeAdjustment.updateMany({
      where: { id, establishmentId, ...IN_FORCE },
      data: { withdrawnAt: new Date(), withdrawnByName: await actorName(tx, profile) },
    });
    if (count === 0) return { error: "not_found" as const };
    await logAudit(profile, "withdraw", "fee_adjustment", id, {}, tx);
    return { success: true as const };
  });
}

/**
 * Whether a receipt about to be shown is a copy. The original is the first one
 * the bursar's office prints; every other print, and what families open, is
 * marked. Each print of the office is in the audit log.
 */
export async function claimOriginal(profile: SessionProfile, paymentId: string) {
  if (profile.role !== "intendant") return false;
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      SELECT pg_advisory_xact_lock(hashtextextended('receipt:' || ${paymentId}, 0))`;
    const printed = await tx.auditLog.count({
      where: { entityType: "payment", entityId: paymentId, action: "print" },
    });
    await logAudit(
      profile,
      "print",
      "payment",
      paymentId,
      { duplicate: printed > 0 },
      tx
    );
    return printed === 0;
  });
}
