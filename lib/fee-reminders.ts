import "server-only";
import { schoolDay, schoolToday } from "@/lib/attendance";
import { getInstallmentPlans } from "@/lib/fees";
import { computeLateAmounts, remind as remindParents, REMINDERS } from "@/lib/finance/reminders";
import { IN_CLASS } from "@/lib/next-year";
import { feeUpcomingTemplate, notifyStudentGuardians } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";

const DAY = 86_400_000;
/** How long before an installment is due the parents are told. */
const BEFORE_DAYS = 3;
/** Students written about at the same time: mail services refuse floods. */
const AT_ONCE = 2;

/**
 * The day's automatic reminders, for every school that turned them on. Safe to
 * call again: a school is served once a day, and a student is left alone until
 * the chosen number of days has passed since the last reminder, by hand or not.
 */
export async function runFeeReminders() {
  const today = new Date(schoolToday());
  const schools = await prisma.establishment.findMany({
    where: { feeReminderEvery: { not: null } },
    select: { id: true, feeReminderEvery: true, feeReminderBefore: true },
  });

  let total = 0;
  for (const school of schools) {
    // Whoever moves the date does the run; a second call finds it done.
    const claim = await prisma.establishment.updateMany({
      where: {
        id: school.id,
        OR: [{ feeReminderRunOn: null }, { feeReminderRunOn: { lt: today } }],
      },
      data: { feeReminderRunOn: today, feeReminderCount: 0 },
    });
    if (claim.count === 0) continue;
    total += await remindSchool(
      school.id,
      school.feeReminderEvery!,
      school.feeReminderBefore,
      today
    );
  }
  return total;
}

async function remindSchool(
  establishmentId: string,
  every: number,
  before: boolean,
  today: Date
) {
  const year = await prisma.schoolYear.findFirst({
    where: { establishmentId, isCurrent: true },
    select: { id: true, startDate: true },
  });
  if (!year) return 0;

  const [overdue, plans, upcoming, students, lastSent] = await Promise.all([
    computeLateAmounts(establishmentId, year),
    getInstallmentPlans(year.id),
    before
      ? prisma.feeInstallment.findMany({
          where: {
            schoolYearId: year.id,
            dueDate: {
              gt: today,
              lte: new Date(today.getTime() + BEFORE_DAYS * DAY),
            },
          },
          select: { id: true, studentId: true },
          orderBy: { dueDate: "asc" },
        })
      : [],
    prisma.student.findMany({
      where: {
        establishmentId,
        enrollments: { some: { schoolYearId: year.id, ...IN_CLASS } },
      },
      select: { id: true, firstName: true, lastName: true },
    }),
    prisma.notification.groupBy({
      by: ["studentId"],
      where: { establishmentId, event: "fee_due_reminder" },
      _max: { createdAt: true },
    }),
  ]);
  // Counted in whole days, so that a run a few minutes early changes nothing.
  const daysSince = new Map(
    lastSent.map((n) => [
      n.studentId,
      Math.round(
        (today.getTime() -
          new Date(schoolDay(n._max.createdAt!)).getTime()) /
          DAY
      ),
    ])
  );
  const quietFor = (studentId: string) => daysSince.get(studentId) ?? Infinity;

  let count = 0;
  const remind = async (student: (typeof students)[number]) => {
    const studentName = `${student.lastName} ${student.firstName}`;
    const overdueAmount = overdue.get(student.id) ?? 0;
    if (overdueAmount > 0) {
      if (quietFor(student.id) < every) return;
      const sent = await remindParents(establishmentId, student, overdueAmount);
      await prisma.auditLog.create({
        data: {
          establishmentId,
          ...REMINDERS,
          entityId: student.id,
          metadata: { overdue: overdueAmount, sent, automatic: true },
        },
      });
      count++;
      return;
    }
    const next = upcoming.find((i) => i.studentId === student.id);
    // Told once for each installment, not on each of the last days.
    if (!next || quietFor(student.id) <= BEFORE_DAYS) return;
    const row = plans.get(student.id)?.rows.find((r) => r.id === next.id);
    if (!row || row.covered) return;
    await notifyStudentGuardians(
      establishmentId,
      student.id,
      "fee_due_reminder",
      (locale) =>
        feeUpcomingTemplate(locale, {
          studentName,
          amount: row.remaining,
          label: row.label,
          dueDate: row.dueDate,
        })
    );
    count++;
  };

  const queue = [...students];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let s = queue.shift(); s; s = queue.shift()) {
        try {
          await remind(s);
        } catch (error) {
          console.error("fee_reminder_failed", error);
        }
      }
    })
  );

  await prisma.establishment.update({
    where: { id: establishmentId },
    data: { feeReminderCount: count },
  });
  return count;
}
