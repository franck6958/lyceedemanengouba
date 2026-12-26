import "server-only";
import { occurrences, type Slot } from "@/lib/lesson-book/rules";
import { prisma } from "@/lib/prisma";
import { applyChanges, duringExam, type PlannedLesson } from "./rules";

const iso = (d: Date) => d.toISOString().slice(0, 10);
const isoOrNull = (d: Date | null) => (d ? iso(d) : null);

export type Lesson = PlannedLesson & {
  className: string;
  subject: { nameFr: string; nameEn: string };
};

export const getSettings = (establishmentId: string) =>
  prisma.teacherAttendanceSettings.upsert({
    where: { establishmentId },
    create: { establishmentId },
    update: {},
  });
export type Settings = Awaited<ReturnType<typeof getSettings>>;

/**
 * The lessons teachers are really expected at between two days, in order: the
 * timetable as it was then, without holidays and exams, and with the lessons
 * cancelled or moved.
 */
export async function getPlannedLessons(
  establishmentId: string,
  from: string,
  to: string,
  only: { staffId?: string; classId?: string } = {}
): Promise<Lesson[]> {
  const year = await prisma.schoolYear.findFirst({
    where: { establishmentId, isCurrent: true },
    select: { id: true, startDate: true, endDate: true },
  });
  if (!year) return [];
  const first = from > iso(year.startDate) ? from : iso(year.startDate);
  const last = to < iso(year.endDate) ? to : iso(year.endDate);
  if (first > last) return [];
  const [start, end] = [new Date(first), new Date(last)];
  const where = {
    establishmentId,
    class: { schoolYearId: year.id },
    staffId: only.staffId ?? { not: null },
    ...(only.classId ? { classId: only.classId } : {}),
  };
  const within = {
    establishmentId,
    startDate: { lte: end },
    endDate: { gte: start },
  };
  const [current, past, holidays, exams, changes, classes, subjects] =
    await Promise.all([
      prisma.lesson.findMany({ where }),
      prisma.pastLesson.findMany({ where: { ...where, validTo: { gte: start } } }),
      prisma.holiday.findMany({ where: within }),
      prisma.schoolEvent.findMany({ where: { ...within, kind: "exam" } }),
      prisma.lessonChange.findMany({
        where: {
          establishmentId,
          ...(only.staffId ? { staffId: only.staffId } : {}),
          ...(only.classId ? { classId: only.classId } : {}),
          OR: [
            { date: { gte: start, lte: end } },
            { newDate: { gte: start, lte: end } },
          ],
        },
      }),
      prisma.class.findMany({
        where: { schoolYearId: year.id },
        select: { id: true, name: true, sectionId: true },
      }),
      prisma.subject.findMany({
        where: { establishmentId },
        select: { id: true, nameFr: true, nameEn: true },
      }),
    ]);
  const slots: (Slot & { room: string | null })[] = [
    ...current.map((l) => ({
      ...l,
      validFrom: isoOrNull(l.validFrom),
      validTo: null,
    })),
    ...past.map((l) => ({
      ...l,
      room: null,
      validFrom: isoOrNull(l.validFrom),
      validTo: iso(l.validTo),
    })),
  ];
  const classOf = new Map(classes.map((c) => [c.id, c]));
  const subjectOf = new Map(subjects.map((s) => [s.id, s]));
  const roomOf = (o: { classId: string; startTime: string; date: string }) =>
    slots.find(
      (s) =>
        s.classId === o.classId &&
        s.startTime === o.startTime &&
        s.dayOfWeek === new Date(o.date).getUTCDay() &&
        s.room
    )?.room ?? null;
  const timetable = occurrences(
    slots,
    first,
    last,
    holidays.map((h) => ({ start: iso(h.startDate), end: iso(h.endDate) }))
  ).map((o): PlannedLesson => ({ ...o, staffId: o.staffId!, room: roomOf(o) }));
  const examList = exams.map((e) => ({
    ...e,
    startDate: iso(e.startDate),
    endDate: iso(e.endDate),
  }));

  return applyChanges(
    timetable.filter(
      (l) => !duringExam(l, classOf.get(l.classId)?.sectionId ?? "", examList)
    ),
    changes.map((c) => ({
      ...c,
      date: iso(c.date),
      newDate: isoOrNull(c.newDate),
    })),
    first,
    last
  ).flatMap((l) => {
    const klass = classOf.get(l.classId);
    const subject = subjectOf.get(l.subjectId);
    return klass && subject ? [{ ...l, className: klass.name, subject }] : [];
  });
}
