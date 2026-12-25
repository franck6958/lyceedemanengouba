import "server-only";
import { prisma } from "@/lib/prisma";

export type DayExcuse = {
  status: "pending" | "accepted" | "refused";
  reply: string | null;
};

/** What a parent has sent for each day, as "2026-12-24". */
export async function getExcusesByDay(studentId: string) {
  const days = await prisma.absenceExcuseDay.findMany({
    where: { studentId },
    select: { date: true, excuse: { select: { status: true, reply: true } } },
  });
  return new Map<string, DayExcuse>(
    days.map((d) => [d.date.toISOString().slice(0, 10), d.excuse])
  );
}

/**
 * Explanations waiting for an answer, oldest first. One whose days have since
 * been justified or corrected by the staff needs none.
 */
export async function getPendingExcuses(establishmentId: string) {
  const excuses = await prisma.absenceExcuse.findMany({
    where: { status: "pending", student: { establishmentId } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      studentId: true,
      reason: true,
      createdAt: true,
      days: { select: { date: true }, orderBy: { date: "asc" } },
      student: {
        select: {
          firstName: true,
          lastName: true,
          enrollments: {
            where: { schoolYear: { isCurrent: true } },
            select: { class: { select: { name: true } } },
          },
        },
      },
    },
  });
  if (excuses.length === 0) return [];
  const [absences, withPhoto] = await Promise.all([
    prisma.absence.findMany({
      where: {
        justified: false,
        studentId: { in: excuses.map((e) => e.studentId) },
        date: { in: excuses.flatMap((e) => e.days.map((d) => d.date)) },
      },
      select: { studentId: true, date: true },
    }),
    // Without loading the pictures themselves.
    prisma.absenceExcuse.findMany({
      where: { id: { in: excuses.map((e) => e.id) }, photo: { not: null } },
      select: { id: true },
    }),
  ]);
  const open = new Set(
    absences.map((a) => `${a.studentId}|${a.date.getTime()}`)
  );
  const photos = new Set(withPhoto.map((e) => e.id));
  return excuses
    .map(({ student, days, ...e }) => ({
      ...e,
      name: `${student.lastName} ${student.firstName}`,
      className: student.enrollments[0]?.class.name ?? null,
      hasPhoto: photos.has(e.id),
      days: days
        .filter((d) => open.has(`${e.studentId}|${d.date.getTime()}`))
        .map((d) => d.date),
    }))
    .filter((e) => e.days.length > 0);
}
