import "server-only";
import { logAudit } from "@/lib/audit";
import type { SessionProfile } from "@/lib/auth/session";
import { familyNoticeTemplate, notifyGuardiansOfStudents } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import type { NoticeValues } from "@/lib/validation/finance";
import { countArrived, type ReminderResult } from "./reminders";

/** Students written about at the same time: mail services refuse floods. */
const AT_ONCE = 2;
const NOTICES = { entityType: "family_notice", action: "send" };

/** The pupils of this year, and whether someone can be written to. */
export async function getNoticeStudents(establishmentId: string, yearId: string) {
  const enrollments = await prisma.enrollment.findMany({
    where: { schoolYearId: yearId, student: { establishmentId } },
    select: {
      class: { select: { id: true, name: true } },
      student: {
        select: {
          id: true,
          matricule: true,
          firstName: true,
          lastName: true,
          guardians: {
            where: {
              guardian: {
                OR: [
                  { phone: { not: null } },
                  { email: { not: null } },
                  { userLink: { disabledAt: null } },
                ],
              },
            },
            select: { guardianId: true },
            take: 1,
          },
        },
      },
    },
    orderBy: [{ student: { lastName: "asc" } }, { student: { firstName: "asc" } }],
  });
  return enrollments.map(({ class: { id, name }, student: s }) => ({
    id: s.id,
    name: `${s.lastName} ${s.firstName}`,
    matricule: s.matricule,
    class: { id, name },
    reachable: s.guardians.length > 0,
  }));
}
export type NoticeStudent = Awaited<ReturnType<typeof getNoticeStudents>>[number];

/** Writes to the parents of these pupils. A second try of the same sending
 *  leaves out those already written to. */
export async function sendNotices(
  profile: SessionProfile,
  { batch, subject, message, student_ids: ids }: NoticeValues
): Promise<ReminderResult> {
  const { establishmentId } = profile;
  const [students, done] = await Promise.all([
    prisma.student.findMany({
      where: {
        establishmentId,
        id: { in: ids },
        enrollments: { some: { schoolYear: { isCurrent: true } } },
      },
      select: { id: true, firstName: true, lastName: true },
    }),
    prisma.auditLog.findMany({
      where: {
        establishmentId,
        ...NOTICES,
        entityId: { in: ids },
        metadata: { path: ["batch"], equals: batch },
      },
      select: { entityId: true },
    }),
  ]);
  const written = new Set(done.map((d) => d.entityId));
  const queue = students.filter((s) => !written.has(s.id));
  const result = { sent: 0, unreached: 0, skipped: students.length - queue.length };
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let s = queue.shift(); s; s = queue.shift()) {
        const start = new Date();
        const studentName = `${s.lastName} ${s.firstName}`;
        await notifyGuardiansOfStudents(
          establishmentId,
          [s.id],
          "family_notice",
          (locale) => familyNoticeTemplate(locale, { studentName, subject, message }),
          s.id,
          { url: "/me/notifications" }
        );
        const sent = await countArrived(s.id, "family_notice", start);
        await logAudit(profile, NOTICES.action, NOTICES.entityType, s.id, {
          batch,
          subject,
          sent,
        });
        if (sent > 0) result.sent++;
        else result.unreached++;
      }
    })
  );
  return result;
}

/** The last sendings, newest first: one line for all the families written to
 *  at once. */
export async function getNoticeHistory(establishmentId: string, take: number) {
  return prisma.$queryRaw<
    { batch: string; subject: string; at: Date; by: string | null; total: number; reached: number }[]
  >`
    SELECT "metadata"->>'batch' AS "batch",
           MIN("metadata"->>'subject') AS "subject",
           MIN("createdAt") AS "at",
           MIN(regexp_replace("actorLabel", ' \\(\\w+\\)$', '')) AS "by",
           COUNT(*)::int AS "total",
           COUNT(*) FILTER (WHERE ("metadata"->>'sent')::int > 0)::int AS "reached"
    FROM "AuditLog"
    WHERE "establishmentId" = ${establishmentId}
      AND "entityType" = ${NOTICES.entityType}
      AND "action" = ${NOTICES.action}
    GROUP BY 1
    ORDER BY "at" DESC
    LIMIT ${take}`;
}
