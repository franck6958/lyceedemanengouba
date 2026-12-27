"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import {
  requireActionProfile,
  ADMIN_ROLES,
  CASHIER_ROLES,
} from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { IN_CLASS } from "@/lib/next-year";
import { classSeries } from "@/lib/school-card";
import {
  initiateCollection,
  momoProvider,
} from "@/lib/payments/mobilemoney";
import {
  classInstallmentSchema,
  feeScheduleSchema,
  installmentSchema,
  REMINDER_INTERVALS,
  momoInitiateSchema,
  type ClassInstallmentValues,
  type ClassTarget,
  type FeeScheduleValues,
  type InstallmentValues,
  type MomoInitiateValues,
} from "@/lib/validation/fees";

/**
 * The classes that a fee or an installment is for: one, those of a series, or
 * all of them (null). Undefined when there is no such class this year.
 */
async function targetClasses(
  establishmentId: string,
  schoolYearId: string,
  target: ClassTarget
) {
  if (!target.class_id && !target.series) return null;
  const classes = await prisma.class.findMany({
    where: { establishmentId, schoolYearId, id: target.class_id },
    select: { id: true, name: true },
  });
  const found = target.series
    ? classes.filter((c) => classSeries(c.name) === target.series)
    : classes;
  return found.length > 0 ? found.map((c) => c.id) : undefined;
}

const ownYear = (establishmentId: string, id: string) =>
  prisma.schoolYear.count({ where: { id, establishmentId } });

export async function createFeeSchedule(values: FeeScheduleValues) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = feeScheduleSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };
  const { establishmentId } = profile;
  const { school_year_id: schoolYearId, category, amount } = parsed.data;
  if (!(await ownYear(establishmentId, schoolYearId))) {
    return { error: "forbidden" as const };
  }
  const classes = await targetClasses(establishmentId, schoolYearId, parsed.data);
  if (classes === undefined) return { error: "no_class" as const };

  await prisma.$transaction(async (tx) => {
    for (const classId of classes ?? [null]) {
      const fee = await tx.feeSchedule.create({
        data: { establishmentId, schoolYearId, classId, category, amount },
      });
      await logAudit(
        profile,
        "create",
        "fee_schedule",
        fee.id,
        { category, amount, classId },
        tx
      );
    }
  });
  revalidatePath("/", "layout");
  return { success: true as const, count: classes?.length ?? 1 };
}

/** A fee entered by mistake: what students owe changes at once. */
export async function deleteFeeSchedule(id: string) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const { establishmentId } = profile;
  const fee = await prisma.feeSchedule.findFirst({
    where: { id, establishmentId },
  });
  if (!fee) return { error: "not_found" as const };
  await prisma.$transaction(async (tx) => {
    await tx.feeSchedule.delete({ where: { id } });
    await logAudit(
      profile,
      "delete",
      "fee_schedule",
      id,
      { category: fee.category, amount: fee.amount, classId: fee.classId },
      tx
    );
  });
  revalidatePath("/", "layout");
  return { success: true as const };
}

/** The same installment for every student now in these classes. */
export async function createClassInstallments(values: ClassInstallmentValues) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = classInstallmentSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };
  const { establishmentId } = profile;
  const { school_year_id: schoolYearId, label, amount, due_date } = parsed.data;
  if (!(await ownYear(establishmentId, schoolYearId))) {
    return { error: "forbidden" as const };
  }
  const classes = await targetClasses(establishmentId, schoolYearId, parsed.data);
  if (classes === undefined) return { error: "no_class" as const };

  const dueDate = new Date(due_date);
  const count = await prisma.$transaction(async (tx) => {
    const enrolled = await tx.enrollment.findMany({
      where: {
        schoolYearId,
        ...IN_CLASS,
        ...(classes && { classId: { in: classes } }),
        // Sent twice, or for two groups that overlap: nobody has it twice.
        student: {
          feeInstallments: { none: { schoolYearId, label, dueDate } },
        },
      },
      select: { studentId: true },
    });
    const made = await tx.feeInstallment.createMany({
      data: enrolled.map(({ studentId }) => ({
        establishmentId,
        studentId,
        schoolYearId,
        label,
        amount,
        dueDate,
      })),
    });
    await logAudit(
      profile,
      "create",
      "fee_installment",
      undefined,
      {
        label,
        amount,
        dueDate: due_date,
        students: made.count,
        series: parsed.data.series ?? null,
        classId: parsed.data.class_id ?? null,
      },
      tx
    );
    return made.count;
  });
  revalidatePath("/", "layout");
  return { success: true as const, count };
}

export async function createInstallment(values: InstallmentValues) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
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
  const profile = await requireActionProfile(...ADMIN_ROLES);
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

/** Turns the automatic reminders on or off, and sets how often they go out. */
export async function setFeeReminders(every: number | null, before: boolean) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  if (every !== null && !REMINDER_INTERVALS.some((days) => days === every)) {
    return { error: "invalid" as const };
  }
  await prisma.establishment.update({
    where: { id: profile.establishmentId },
    data: { feeReminderEvery: every, feeReminderBefore: before === true },
  });
  await logAudit(
    profile,
    "fee_reminders",
    "establishment",
    profile.establishmentId,
    { every, before: before === true }
  );
  revalidatePath("/", "layout");
  return { success: true as const };
}

/** Starts a Mobile Money collection; confirmation arrives via the webhook. */
export async function initiateMobileMoneyPayment(values: MomoInitiateValues) {
  const profile = await requireActionProfile(...CASHIER_ROLES);
  const parsed = momoInitiateSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  const student = await prisma.student.findFirst({
    where: {
      id: parsed.data.student_id,
      establishmentId: profile.establishmentId,
    },
    select: { id: true },
  });
  if (!student) return { error: "forbidden" as const };

  // Checked before charging: an invalid year would make the confirmed payment
  // impossible to record.
  const schoolYear = await prisma.schoolYear.findFirst({
    where: {
      id: parsed.data.school_year_id,
      establishmentId: profile.establishmentId,
    },
    select: { id: true },
  });
  if (!schoolYear) return { error: "forbidden" as const };

  const externalRef = `MOMO-${randomUUID()}`;
  const tx = await prisma.mobileMoneyTransaction.create({
    data: {
      establishmentId: profile.establishmentId,
      studentId: parsed.data.student_id,
      schoolYearId: parsed.data.school_year_id,
      amount: parsed.data.amount,
      phone: parsed.data.phone,
      provider: momoProvider(),
      externalRef,
    },
  });

  const result = await initiateCollection({
    amount: parsed.data.amount,
    phone: parsed.data.phone,
    externalRef,
    description: `Scolarité ${parsed.data.student_id}`,
  });

  if (!result.ok) {
    console.error("[momo] initiate failed", { externalRef, error: result.error });
    if (result.uncertain) {
      // Stay pending: the webhook will settle it if the request went through.
      revalidatePath("/", "layout");
      return { error: "initiate_uncertain" as const };
    }
    await prisma.mobileMoneyTransaction.updateMany({
      where: { id: tx.id, status: "pending" },
      data: { status: "failed" },
    });
    return {
      error:
        result.error === "momo_not_configured"
          ? ("not_configured" as const)
          : ("initiate_failed" as const),
    };
  }

  await prisma.mobileMoneyTransaction.update({
    where: { id: tx.id },
    data: { providerRef: result.providerRef ?? null },
  });
  await logAudit(profile, "initiate", "momo", tx.id, {
    amount: parsed.data.amount,
  });
  revalidatePath("/", "layout");
  return { success: true as const };
}
