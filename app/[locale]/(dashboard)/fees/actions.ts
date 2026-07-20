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
import {
  notifyStudentGuardians,
  paymentTemplate,
  feeReminderTemplate,
} from "@/lib/notifications";
import { getStudentInstallments } from "@/lib/fees";
import {
  feeScheduleSchema,
  paymentSchema,
  installmentSchema,
  type FeeScheduleValues,
  type PaymentValues,
  type InstallmentValues,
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

export async function createInstallment(values: InstallmentValues) {
  const profile = await requireActionProfile(...REGISTRAR_ROLES);
  const parsed = installmentSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  const student = await prisma.student.findFirst({
    where: {
      id: parsed.data.student_id,
      establishmentId: profile.establishmentId,
    },
    select: { id: true },
  });
  if (!student) return { error: "forbidden" as const };

  let installmentId: string;
  try {
    const inst = await prisma.feeInstallment.create({
      data: {
        establishmentId: profile.establishmentId,
        studentId: parsed.data.student_id,
        schoolYearId: parsed.data.school_year_id,
        label: parsed.data.label,
        amount: parsed.data.amount,
        dueDate: new Date(parsed.data.due_date),
      },
    });
    installmentId = inst.id;
  } catch (error) {
    return { error: error instanceof Error ? error.message : "unknown" };
  }

  await logAudit(profile, "create", "fee_installment", installmentId);
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function deleteInstallment(installmentId: string) {
  const profile = await requireActionProfile(...REGISTRAR_ROLES);
  const inst = await prisma.feeInstallment.findFirst({
    where: { id: installmentId, establishmentId: profile.establishmentId },
    select: { id: true },
  });
  if (!inst) return { error: "not_found" as const };

  await prisma.feeInstallment.delete({ where: { id: installmentId } });
  await logAudit(profile, "delete", "fee_installment", installmentId);
  revalidatePath("/", "layout");
  return { success: true as const };
}

/** Notifies a student's guardians of their overdue fee balance (best-effort). */
export async function remindOverdue(studentId: string, schoolYearId: string) {
  const profile = await requireActionProfile(...REGISTRAR_ROLES);

  const student = await prisma.student.findFirst({
    where: { id: studentId, establishmentId: profile.establishmentId },
    select: { firstName: true, lastName: true },
  });
  if (!student) return { error: "forbidden" as const };

  const { overdueAmount } = await getStudentInstallments(
    studentId,
    schoolYearId
  );
  if (overdueAmount <= 0) return { error: "no_overdue" as const };

  await notifyStudentGuardians(
    profile.establishmentId,
    studentId,
    "fee_due_reminder",
    (locale) =>
      feeReminderTemplate(locale, {
        studentName: `${student.lastName} ${student.firstName}`,
        overdueAmount,
      })
  );

  await logAudit(profile, "remind", "fee_installment", studentId, {
    overdue: overdueAmount,
  });
  return { success: true as const, overdueAmount };
}
