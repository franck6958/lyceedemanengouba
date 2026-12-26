import "server-only";
import { schoolToday } from "@/lib/attendance";
import { COUNCIL_ROLES, type SessionProfile } from "@/lib/auth/session";
import type { Prisma, StudentAlertKind } from "@/lib/generated/prisma/client";
import { toLocale } from "@/i18n/routing";
import { IN_CLASS } from "@/lib/next-year";
import { pushToUsers } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";

const DAY = 86_400_000;
/** Points lost from one sequence to the next that call for attention. */
const DROP = 2;
/** Fewer subjects say nothing about the average, while grades come in. */
const MIN_SUBJECTS = 3;
/** The same rule as on "Le lycée en direct". */
export const ABSENCE_DAYS = 3;
const ABSENCE_WINDOW = 14;

/** The main teacher deals with the alerts of the class; so can the direction. */
export const canHandleAlerts = (
  profile: SessionProfile,
  klass: { mainTeacherId: string | null }
) =>
  COUNCIL_ROLES.includes(profile.role) ||
  (!!profile.staffId && klass.mainTeacherId === profile.staffId);

/**
 * After grades are saved: whose average fell since the sequence before. Only
 * subjects graded in both count, so that a missing grade is not a fall.
 */
export async function refreshGradeAlerts(classId: string, sequenceId: string) {
  try {
    const klass = await prisma.class.findUnique({
      where: { id: classId },
      select: {
        sectionId: true,
        schoolYearId: true,
        classSubjects: { select: { subjectId: true, coefficient: true } },
        enrollments: { where: IN_CLASS, select: { studentId: true } },
      },
    });
    if (!klass) return;
    const sequences = await prisma.sequence.findMany({
      where: {
        term: { schoolYearId: klass.schoolYearId, sectionId: klass.sectionId },
      },
      select: { id: true },
      orderBy: [{ term: { order: "asc" } }, { order: "asc" }],
    });
    const at = sequences.findIndex((s) => s.id === sequenceId);
    if (at < 0) return;
    // A corrected grade also changes the comparison of the next sequence.
    for (const i of [at, at + 1]) {
      if (i < 1 || i >= sequences.length) continue;
      await compareSequences(
        classId,
        klass,
        sequences[i - 1].id,
        sequences[i].id
      );
    }
  } catch (error) {
    console.error("grade_alerts_failed", error);
  }
}

async function compareSequences(
  classId: string,
  klass: {
    classSubjects: { subjectId: string; coefficient: Prisma.Decimal }[];
    enrollments: { studentId: string }[];
  },
  previousId: string,
  latestId: string
) {
  const grades = await prisma.grade.findMany({
    where: { classId, sequenceId: { in: [previousId, latestId] } },
    select: { studentId: true, subjectId: true, sequenceId: true, score: true },
  });
  const scoreOf = new Map(
    grades.map((g) => [
      `${g.studentId}|${g.subjectId}|${g.sequenceId}`,
      Number(g.score),
    ])
  );
  const needed = Math.min(MIN_SUBJECTS, klass.classSubjects.length);

  for (const { studentId } of klass.enrollments) {
    let before = 0;
    let after = 0;
    let coefficients = 0;
    let common = 0;
    for (const { subjectId, coefficient } of klass.classSubjects) {
      const a = scoreOf.get(`${studentId}|${subjectId}|${previousId}`);
      const b = scoreOf.get(`${studentId}|${subjectId}|${latestId}`);
      if (a === undefined || b === undefined) continue;
      const weight = Number(coefficient);
      before += a * weight;
      after += b * weight;
      coefficients += weight;
      common++;
    }
    const fell =
      common >= needed &&
      coefficients > 0 &&
      (before - after) / coefficients >= DROP;
    const key = latestId;
    if (!fell) {
      await prisma.studentAlert.deleteMany({
        where: { studentId, kind: "grades", key, handledAt: null },
      });
      continue;
    }
    await raise(classId, studentId, "grades", key, {
      before: Math.round((before / coefficients) * 100) / 100,
      after: Math.round((after / coefficients) * 100) / 100,
    });
  }
}

/** After a roll call or a justification: who keeps being absent. */
export async function refreshAbsenceAlerts(classId: string) {
  try {
    const today = schoolToday();
    const since = new Date(
      new Date(today).getTime() - (ABSENCE_WINDOW - 1) * DAY
    );
    const [absences, alerts] = await Promise.all([
      prisma.absence.findMany({
        where: {
          classId,
          justified: false,
          date: { gte: since },
          student: { enrollments: { some: { classId, ...IN_CLASS } } },
        },
        select: { studentId: true, date: true },
      }),
      prisma.studentAlert.findMany({
        where: { classId, kind: "absences" },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const students = new Set([
      ...absences.map((a) => a.studentId),
      ...alerts.filter((a) => !a.handledAt).map((a) => a.studentId),
    ]);
    for (const studentId of students) {
      const own = alerts.filter((a) => a.studentId === studentId);
      const open = own.find((a) => !a.handledAt);
      const handledAt = own.find((a) => a.handledAt)?.handledAt;
      // Absences the teacher has already dealt with are not told again.
      const days = absences.filter(
        (a) =>
          a.studentId === studentId && (!handledAt || a.date > handledAt)
      ).length;
      if (days < ABSENCE_DAYS) {
        if (open) {
          await prisma.studentAlert.deleteMany({ where: { id: open.id } });
        }
      } else if (open) {
        await prisma.studentAlert.updateMany({
          where: { id: open.id },
          data: { days },
        });
      } else {
        await raise(classId, studentId, "absences", today, { days });
      }
    }
  } catch (error) {
    console.error("absence_alerts_failed", error);
  }
}

/** Keeps the alert up to date, and tells the main teacher the first time. */
async function raise(
  classId: string,
  studentId: string,
  kind: StudentAlertKind,
  key: string,
  figures: { before?: number; after?: number; days?: number }
) {
  const { count } = await prisma.studentAlert.createMany({
    data: [{ classId, studentId, kind, key, ...figures }],
    skipDuplicates: true,
  });
  if (count === 0) {
    await prisma.studentAlert.updateMany({
      where: { studentId, kind, key, handledAt: null },
      data: figures,
    });
    return;
  }
  const [student, klass] = await Promise.all([
    prisma.student.findUniqueOrThrow({
      where: { id: studentId },
      select: { firstName: true, lastName: true },
    }),
    prisma.class.findUniqueOrThrow({
      where: { id: classId },
      select: {
        name: true,
        mainTeacherId: true,
        mainTeacher: {
          select: { userLink: { select: { preferredLocale: true } } },
        },
      },
    }),
  ]);
  if (!klass.mainTeacherId) return;
  const locale = toLocale(klass.mainTeacher?.userLink?.preferredLocale);
  const number = (n: number) =>
    n.toFixed(2).replace(".", /^(fr|es|de)$/.test(locale) ? "," : ".");
  const reason =
    kind === "grades"
      ? {
          fr: "Moyenne en baisse : de {a} à {b}.",
          en: "Average down from {a} to {b}.",
          es: "Media a la baja: de {a} a {b}.",
          zh: "平均分下降：从 {a} 降至 {b}。",
          de: "Durchschnitt gesunken: von {a} auf {b}.",
          ar: "انخفاض المعدل: من {a} إلى {b}.",
        }[locale]
          .replace("{a}", number(figures.before!))
          .replace("{b}", number(figures.after!))
      : {
          fr: "{n} absences non justifiées en deux semaines.",
          en: "{n} unjustified absences in two weeks.",
          es: "{n} ausencias sin justificar en dos semanas.",
          zh: "两周内 {n} 次无正当理由缺勤。",
          de: "{n} unentschuldigte Abwesenheiten in zwei Wochen.",
          ar: "عدد الغيابات غير المبرَّرة خلال أسبوعين: {n}.",
        }[locale].replace("{n}", String(figures.days));
  await pushToUsers(
    { staffId: klass.mainTeacherId },
    {
      title: `${student.lastName} ${student.firstName} (${klass.name})`,
      body: reason,
      url: `/students/${studentId}`,
    }
  );
}

/** Open alerts of some classes, latest first. */
export async function getStudentAlerts(classIds: string[]) {
  if (classIds.length === 0) return [];
  const alerts = await prisma.studentAlert.findMany({
    where: {
      classId: { in: classIds },
      handledAt: null,
      student: {
        enrollments: { some: { classId: { in: classIds }, ...IN_CLASS } },
      },
    },
    include: {
      student: { select: { firstName: true, lastName: true } },
      class: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  return alerts.map((a) => ({
    id: a.id,
    studentId: a.studentId,
    name: `${a.student.lastName} ${a.student.firstName}`,
    className: a.class.name,
    kind: a.kind,
    before: a.before === null ? null : Number(a.before),
    after: a.after === null ? null : Number(a.after),
    days: a.days,
  }));
}
