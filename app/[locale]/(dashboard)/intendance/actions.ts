"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import {
  ADMIN_ROLES,
  CASHIER_ROLES,
  FINANCE_ROLES,
  requireActionProfile,
} from "@/lib/auth/session";
import { pushAnswer } from "@/lib/finance/answers";
import * as cancellations from "@/lib/finance/cancellations";
import * as cash from "@/lib/finance/cash";
import * as expenses from "@/lib/finance/expenses";
import { sendNotices } from "@/lib/finance/notices";
import * as payments from "@/lib/finance/payments";
import { sendReminders } from "@/lib/finance/reminders";
import { notifyStudentGuardians, paymentTemplate } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import {
  balancesSchema,
  type BalancesValues,
  cancellationSchema,
  type CancellationValues,
  closingSchema,
  type ClosingValues,
  decisionSchema,
  type DecisionValues,
  noticeSchema,
  type NoticeValues,
  paymentRequestSchema,
  type PaymentRequest,
  reductionSchema,
  type ReductionValues,
  thresholdSchema,
  transferSchema,
  type TransferValues,
} from "@/lib/validation/finance";

const refresh = () => revalidatePath("/", "layout");

export async function recordPayment(values: PaymentRequest) {
  const profile = await requireActionProfile(...CASHIER_ROLES);
  const parsed = paymentRequestSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };
  const result = await payments.recordPayment(profile, parsed.data);
  if (!("payment" in result) || !result.payment) return result;

  const { payment } = parsed.data;
  if (!result.payment.repeated) {
    const { receiptNumber } = result.payment;
    // The cashier does not wait for the messages to leave.
    after(async () => {
      try {
        const student = await prisma.student.findUniqueOrThrow({
          where: { id: payment.student_id },
          select: { firstName: true, lastName: true },
        });
        await notifyStudentGuardians(
          profile.establishmentId,
          payment.student_id,
          "fee_payment_recorded",
          (locale) =>
            paymentTemplate(locale, {
              studentName: `${student.lastName} ${student.firstName}`,
              amount: payment.amount,
              receiptNumber,
            })
        );
      } catch (error) {
        console.error("payment_notification_failed", error);
      }
    });
  }
  refresh();
  return result;
}

export async function requestCancellation(values: CancellationValues) {
  const profile = await requireActionProfile(...CASHIER_ROLES);
  const parsed = cancellationSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };
  const result = await cancellations.requestCancellation(profile, parsed.data);
  refresh();
  return result;
}

export async function decideCancellation(values: DecisionValues) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = decisionSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };
  const result = await cancellations.decideCancellation(profile, parsed.data);
  if ("success" in result) {
    after(() => pushAnswer("cancellation", parsed.data.request_id));
  }
  refresh();
  return result;
}

/** An expense above the threshold. */
export async function decideExpense(values: DecisionValues) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = decisionSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };
  const result = await expenses.decideExpense(profile, parsed.data);
  if ("success" in result) {
    after(() => pushAnswer("expense", parsed.data.request_id));
  }
  refresh();
  return result;
}

export async function setExpenseThreshold(threshold: number | null) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = thresholdSchema.safeParse(threshold);
  if (!parsed.success) return { error: "invalid" as const };
  const result = await expenses.setExpenseThreshold(profile, parsed.data);
  refresh();
  return result;
}

/** Between the cash box and the bank. */
export async function recordTransfer(values: TransferValues) {
  const profile = await requireActionProfile(...CASHIER_ROLES);
  const parsed = transferSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };
  const result = await cash.recordTransfer(profile, parsed.data);
  refresh();
  return result;
}

export async function closeDay(values: ClosingValues) {
  const profile = await requireActionProfile(...CASHIER_ROLES);
  const parsed = closingSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };
  const result = await cash.closeDay(profile, parsed.data);
  refresh();
  return result;
}

export async function setBalances(values: BalancesValues) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = balancesSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };
  const result = await cash.setBalances(profile, parsed.data);
  refresh();
  return result;
}

export async function addReduction(values: ReductionValues) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = reductionSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };
  const result = await payments.addReduction(profile, parsed.data);
  refresh();
  return result;
}

export async function withdrawReduction(id: string) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const result = await payments.withdrawReduction(profile, String(id));
  refresh();
  return result;
}

/** A few students per call, so that each one ends in time. */
const REMINDERS_AT_ONCE = 10;

export async function remindParents(studentIds: string[]) {
  const profile = await requireActionProfile(...FINANCE_ROLES);
  if (
    !Array.isArray(studentIds) ||
    studentIds.length === 0 ||
    studentIds.length > REMINDERS_AT_ONCE ||
    !studentIds.every((id) => typeof id === "string")
  ) {
    return { error: "invalid" as const };
  }
  const result = await sendReminders(profile, studentIds);
  refresh();
  return result ?? { error: "no_year" as const };
}

/** The office's own words to the parents of some pupils, a few per call. */
export async function sendNotice(values: NoticeValues) {
  const profile = await requireActionProfile(...FINANCE_ROLES);
  const parsed = noticeSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };
  const result = await sendNotices(profile, parsed.data);
  refresh();
  return result;
}
