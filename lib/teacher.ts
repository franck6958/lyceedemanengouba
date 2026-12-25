import "server-only";
import { schoolToday } from "@/lib/attendance";
import { IN_CLASS } from "@/lib/next-year";
import { prisma } from "@/lib/prisma";

export type TeacherClass = Awaited<ReturnType<typeof getTeacherClasses>>[number];

/**
 * This year's classes of a teacher: those they are assigned to and those they
 * are the main teacher of, with today's roll call and, for each subject, the
 * sequence whose grades are being entered.
 */
export async function getTeacherClasses(staffId: string) {
  const classes = await prisma.class.findMany({
    where: {
      schoolYear: { isCurrent: true },
      OR: [{ mainTeacherId: staffId }, { staffAssignments: { some: { staffId } } }],
    },
    select: {
      id: true,
      name: true,
      sectionId: true,
      mainTeacherId: true,
      _count: { select: { enrollments: { where: IN_CLASS } } },
      staffAssignments: {
        where: { staffId },
        select: { subject: { select: { id: true, nameFr: true, nameEn: true } } },
      },
    },
    orderBy: { name: "asc" },
  });
  const classIds = classes.map((c) => c.id);
  const subjectIds = classes.flatMap((c) =>
    c.staffAssignments.map((a) => a.subject.id)
  );

  const [terms, grades, rollCalls] = await Promise.all([
    prisma.term.findMany({
      where: {
        schoolYear: { isCurrent: true },
        sectionId: { in: classes.map((c) => c.sectionId) },
      },
      select: {
        sectionId: true,
        sequences: {
          select: { id: true, name: true },
          orderBy: { order: "asc" },
        },
      },
      orderBy: { order: "asc" },
    }),
    prisma.grade.groupBy({
      by: ["classId", "subjectId", "sequenceId"],
      where: {
        classId: { in: classIds },
        subjectId: { in: subjectIds },
        // Pupils who left keep their grades but are no longer expected.
        student: {
          enrollments: { some: { classId: { in: classIds }, ...IN_CLASS } },
        },
      },
      _count: true,
    }),
    prisma.attendanceRecord.groupBy({
      by: ["classId", "present"],
      where: { classId: { in: classIds }, date: new Date(schoolToday()) },
      _count: true,
    }),
  ]);

  const entered = new Map(
    grades.map((g) => [`${g.classId}/${g.subjectId}/${g.sequenceId}`, g._count])
  );

  return classes.map((c) => {
    const students = c._count.enrollments;
    const sequences = terms
      .filter((t) => t.sectionId === c.sectionId)
      .flatMap((t) => t.sequences);
    const calls = rollCalls.filter((r) => r.classId === c.id);

    return {
      id: c.id,
      name: c.name,
      students,
      isMainTeacher: c.mainTeacherId === staffId,
      rollCall:
        calls.length === 0
          ? null
          : { absent: calls.find((r) => !r.present)?._count ?? 0 },
      subjects: c.staffAssignments.map(({ subject }) => {
        const progress = sequences.map((sequence) => ({
          ...sequence,
          entered: entered.get(`${c.id}/${subject.id}/${sequence.id}`) ?? 0,
        }));
        // The last sequence started, or the one after it once complete: a
        // grade missing long ago must not hold the teacher back.
        const last = progress.findLastIndex((s) => s.entered > 0);
        const current =
          last >= 0 && progress[last].entered < students
            ? progress[last]
            : (progress[last + 1] ?? null);
        return {
          ...subject,
          current,
          /** Where to go once everything is entered. */
          last: progress.at(-1) ?? null,
        };
      }),
    };
  });
}
