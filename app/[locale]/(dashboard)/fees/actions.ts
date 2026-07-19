"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import {
  requireActionProfile,
  ADMIN_ROLES,
  REGISTRAR_ROLES,
} from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { notifyStudentGuardians, paymentTemplate } from "@/lib/notifications";
import {
  feeScheduleSchema,
  paymentSchema,
  type FeeScheduleValues,
  type PaymentValues,
} from "@/lib/validation/fees";

export async function createFeeSchedule(values: FeeScheduleValues) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = feeScheduleSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  let feeScheduleId: string;
  try {
    const fee = await prisma.feeSchedule.create({
      data: {
        establishmentId: profile.establishmentId,
        schoolYearId: parsed.data.school_year_id,
        classId: parsed.data.class_id || null,
        category: parsed.data.category,
        amount: parsed.data.amount,
      },
    });
    feeScheduleId = fee.id;
  } catch (error) {
    return { error: error instanceof Error ? error.message : "unknown" };
  }

  await logAudit(profile, "create", "fee_schedule", feeScheduleId);
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function recordPayment(values: PaymentValues) {
  const profile = await requireActionProfile(...REGISTRAR_ROLES);
  const parsed = paymentSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  const receiptNumber = `REC-${new Date().getFullYear()}-${randomUUID()
    .slice(0, 8)
    .toUpperCase()}`;

  let paymentId: string;
  try {
    const payment = await prisma.payment.create({
      data: {
        studentId: parsed.data.student_id,
        schoolYearId: parsed.data.school_year_id,
        amount: parsed.data.amount,
        method: parsed.data.method,
        reference: parsed.data.reference || null,
        receiptNumber,
        recordedById: profile.staffId,
      },
    });
    paymentId = payment.id;
  } catch (error) {
    return { error: error instanceof Error ? error.message : "unknown" };
  }

  await logAudit(profile, "create", "payment", paymentId, {
    amount: parsed.data.amount,
  });

  // Notify the student's guardians that the payment was received (best-effort).
  const student = await prisma.student.findUnique({
    where: { id: parsed.data.student_id },
    select: { firstName: true, lastName: true },
  });
  if (student) {
    await notifyStudentGuardians(
      profile.establishmentId,
      parsed.data.student_id,
      "fee_payment_recorded",
      (locale) =>
        paymentTemplate(locale, {
          studentName: `${student.lastName} ${student.firstName}`,
          amount: parsed.data.amount,
          receiptNumber,
        })
    );
  }

  revalidatePath("/", "layout");
  return { success: true as const, receiptNumber };
}
