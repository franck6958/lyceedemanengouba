import "server-only";
import { schoolToday } from "@/lib/attendance";
import { logAudit } from "@/lib/audit";
import type { SessionProfile } from "@/lib/auth/session";
import { computeArrears, computeOverdueAmounts } from "@/lib/fees";
import type { NotificationEvent } from "@/lib/generated/prisma/client";
import { feeReminderTemplate, notifyStudentGuardians } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";

/** Students written about at the same time: mail services refuse floods. */
const AT_ONCE = 2;

/** Reminders, by hand or automatic, in the audit log. The entry is about the
 *  student; "fee_installment" is the name it has always had. */
export const REMINDERS = { entityType: "fee_installment", action: "remind" };

/** What each student should have paid by now: late installments, and what is
 *  carried over from the years before. */
export async function computeLateAmounts(
  establishmentId: string,
  year: { id: string; startDate: Date }
) {
  const [late, arrears] = await Promise.all([
    computeOverdueAmounts(year.id),
    computeArrears(establishmentId, year),
  ]);
  for (const [id, { total }] of arrears) {
    // An advance from an earlier year is taken off what is late.
    const amount = (late.get(id) ?? 0) + total;
    if (amount > 0) late.set(id, amount);
    else late.delete(id);
  }
  return late;
}

export type ReminderResult = {
  /** Reached by e-mail, by SMS or in their account. */
  sent: number;
  /** No parent has an address or a number that works. */
  unreached: number;
  /** Not late, or reminded today already. */
  skipped: number;
};

/** Reminds the parents of these students, at most once a day for each. */
export async function sendReminders(
  profile: SessionProfile,
  studentIds: string[]
): Promise<ReminderResult | null> {
  const { establishmentId } = profile;
  const year = await prisma.schoolYear.findFirst({
    where: { establishmentId, isCurrent: true },
    select: { id: true, startDate: true },
  });
  if (!year) return null;
  const midnight = new Date(`${schoolToday()}T00:00:00+01:00`);
  const [late, students, done] = await Promise.all([
    computeLateAmounts(establishmentId, year),
    prisma.student.findMany({
      where: { establishmentId, id: { in: studentIds } },
      select: { id: true, firstName: true, lastName: true },
    }),
    prisma.auditLog.findMany({
      where: {
        establishmentId,
        ...REMINDERS,
        entityId: { in: studentIds },
        createdAt: { gte: midnight },
      },
      select: { entityId: true },
    }),
  ]);
  const reminded = new Set(done.map((d) => d.entityId));
  const queue = students.filter((s) => late.has(s.id) && !reminded.has(s.id));
  const result = { sent: 0, unreached: 0, skipped: students.length - queue.length };
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let s = queue.shift(); s; s = queue.shift()) {
        const overdue = late.get(s.id)!;
        const sent = await remind(establishmentId, s, overdue);
        await logAudit(profile, REMINDERS.action, REMINDERS.entityType, s.id, {
          overdue,
          sent,
        });
        if (sent > 0) result.sent++;
        else result.unreached++;
      }
    })
  );
  return result;
}

/** Writes to the parents; returns how many messages left. */
export async function remind(
  establishmentId: string,
  student: { id: string; firstName: string; lastName: string },
  overdueAmount: number
) {
  const start = new Date();
  await notifyStudentGuardians(
    establishmentId,
    student.id,
    "fee_due_reminder",
    (locale) =>
      feeReminderTemplate(locale, {
        studentName: `${student.lastName} ${student.firstName}`,
        overdueAmount,
      })
  );
  return countArrived(student.id, "fee_due_reminder", start);
}

/** Messages about a student that left since then. The one kept for the bell
 *  only counts when the parent has an account to read it with. */
export function countArrived(
  studentId: string,
  event: NotificationEvent,
  since: Date
) {
  return prisma.notification.count({
    where: {
      studentId,
      event,
      status: "sent",
      createdAt: { gte: since },
      OR: [
        { channel: { not: "app" } },
        { guardian: { userLink: { disabledAt: null } } },
      ],
    },
  });
}
