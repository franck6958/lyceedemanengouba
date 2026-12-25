import "server-only";
import { toRemarkResults, type RemarkResults } from "@/lib/council-remark";
import type { RemarkLang } from "@/lib/council-messages";
import { datedTerms } from "@/lib/lateness";
import { prisma } from "@/lib/prisma";
import { computeReportCards } from "@/lib/report-card";
import {
  isYearDecision,
  type ConductField,
  type CouncilField,
  type YearDecision,
} from "@/lib/report-card-fields";
import { studentPhotoUrl } from "@/lib/student-photo";

export type RoomRecord = {
  remark: string;
  /** Null until the council has decided for this student. */
  council: Record<CouncilField, boolean> | null;
  decision: YearDecision | null;
};

export type RoomStudent = {
  id: string;
  firstName: string;
  lastName: string;
  matricule: string;
  photoUrl: string | null;
  average: number | null;
  rank: number | null;
  /** Average of the term before; null for the first one. */
  previousAverage: number | null;
  /** Annual average, on the last term only. */
  yearAverage: number | null;
  /** One average per sequence of the year up to this term. */
  curve: (number | null)[];
  subjects: { id: string; name: string; average: number | null }[];
  results: RemarkResults;
  absences: { days: number; unjustifiedDays: number };
  /** Figures of the term typed on the report card. They are saved back as they are. */
  conduct: Record<ConductField, number | null>;
  sanctions: number;
  /** In the term when its dates are known, otherwise in the year. */
  lates: { count: number; inTerm: boolean };
  record: RoomRecord;
};

export type CouncilRoomData = {
  isLastTerm: boolean;
  classSize: number;
  classAverage: number | null;
  passCount: number;
  best: number | null;
  /** Averages of the class, in step with those of a student. */
  classCurve: (number | null)[];
  classSubjects: Record<string, number | null>;
  students: RoomStudent[];
};

function mean(values: (number | null)[]): number | null {
  const known = values.filter((v): v is number => v !== null);
  return known.length > 0
    ? known.reduce((a, b) => a + b, 0) / known.length
    : null;
}

/** Everything the class council looks at for one term. The figures are those of
 *  the report card, so what is shown is what will be printed. */
export async function getCouncilRoom(
  klass: { id: string; schoolYearId: string; sectionId: string },
  termId: string,
  /** Language of the report card, and the one the screen is read in. */
  lang: { remark: RemarkLang; screen: RemarkLang }
): Promise<CouncilRoomData | null> {
  const [year, enrollments] = await Promise.all([
    prisma.schoolYear.findUniqueOrThrow({
      where: { id: klass.schoolYearId },
      select: {
        startDate: true,
        endDate: true,
        terms: {
          where: { sectionId: klass.sectionId },
          select: { id: true, name: true, order: true, startsOn: true },
        },
      },
    }),
    // The same students as in the PDF of the class.
    prisma.enrollment.findMany({
      where: { classId: klass.id, status: { in: ["active", "repeating"] } },
      select: {
        student: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            matricule: true,
            gender: true,
            photo: { select: { updatedAt: true } },
          },
        },
      },
      orderBy: [
        { student: { lastName: "asc" } },
        { student: { firstName: "asc" } },
      ],
    }),
  ]);
  const ids = enrollments.map((e) => e.student.id);
  const thisYear = {
    studentId: { in: ids },
    date: { gte: year.startDate, lte: year.endDate },
  };
  const dated = datedTerms(year.terms, year.startDate);
  const position = dated?.findIndex((term) => term.id === termId) ?? -1;
  const nextStart = position >= 0 ? dated![position + 1]?.start : undefined;
  const [cards, remarks, absences, sanctions, lates] = await Promise.all([
    computeReportCards(ids, klass, termId),
    prisma.reportCardRemark.findMany({
      where: { termId, studentId: { in: ids } },
    }),
    prisma.absence.groupBy({
      by: ["studentId", "justified"],
      where: thisYear,
      _count: true,
    }),
    prisma.sanction.groupBy({
      by: ["studentId"],
      where: thisYear,
      _count: true,
    }),
    prisma.attendanceRecord.groupBy({
      by: ["studentId"],
      where: {
        studentId: { in: ids },
        late: true,
        date:
          position < 0
            ? thisYear.date
            : {
                gte: dated![position].start,
                ...(nextStart ? { lt: nextStart } : { lte: year.endDate }),
              },
      },
      _count: true,
    }),
  ]);
  if (!cards) return null;

  const remarkOf = new Map(remarks.map((r) => [r.studentId, r]));
  const latesOf = new Map(lates.map((l) => [l.studentId, l._count]));
  const sanctionsOf = new Map(sanctions.map((s) => [s.studentId, s._count]));
  const days = (studentId: string, unjustifiedOnly: boolean) =>
    absences
      .filter(
        (a) => a.studentId === studentId && !(unjustifiedOnly && a.justified)
      )
      .reduce((n, a) => n + a._count, 0);
  const number = (value: { toString(): string } | null | undefined) =>
    value == null ? null : Number(value);

  const students = enrollments.map(({ student: s }): RoomStudent => {
    const card = cards.get(s.id)!;
    const rows = card.groups.flatMap((g) => g.rows);
    const r = remarkOf.get(s.id);
    const before = card.termRecap.slice(0, card.termIndex);
    const held =
      r &&
      [
        r.workBlame,
        r.conductWarning,
        r.conductBlame,
        r.honourRoll,
        r.encouragements,
        r.congratulations,
      ].some((v) => v !== null);
    return {
      id: s.id,
      firstName: s.firstName,
      lastName: s.lastName,
      matricule: s.matricule,
      photoUrl: studentPhotoUrl({
        id: s.id,
        gender: s.gender,
        photoVersion: s.photo?.updatedAt.getTime() ?? null,
      }),
      average: card.average,
      rank: card.rank,
      previousAverage: before.at(-1) ?? null,
      yearAverage: card.annual?.average ?? null,
      curve: card.sequenceRecap.slice(
        0,
        card.sequenceOffset + card.sequences.length
      ),
      subjects: rows.map((row) => ({
        id: row.subjectId,
        name: lang.screen === "en" ? row.nameEn : row.nameFr,
        average: row.average,
      })),
      results: toRemarkResults(card.average, rows, lang.remark),
      absences: { days: days(s.id, false), unjustifiedDays: days(s.id, true) },
      conduct: {
        absenceHours: number(r?.absenceHours),
        unjustifiedHours: number(r?.unjustifiedHours),
        detentionHours: number(r?.detentionHours),
        exclusionDays: number(r?.exclusionDays),
      },
      sanctions: sanctionsOf.get(s.id) ?? 0,
      lates: { count: latesOf.get(s.id) ?? 0, inTerm: position >= 0 },
      record: {
        remark: r?.remark ?? "",
        council: held
          ? {
              workBlame: !!r.workBlame,
              conductWarning: !!r.conductWarning,
              conductBlame: !!r.conductBlame,
              honourRoll: !!r.honourRoll,
              encouragements: !!r.encouragements,
              congratulations: !!r.congratulations,
            }
          : null,
        decision: isYearDecision(r?.decision) ? r.decision : null,
      },
    };
  });

  const card = cards.values().next().value;
  return {
    isLastTerm: card?.isLastTerm ?? false,
    classSize: card?.classSize ?? 0,
    classAverage: card?.classAverage ?? null,
    passCount: card?.passCount ?? 0,
    best: card?.best ?? null,
    classCurve: (students[0]?.curve ?? []).map((_, i) =>
      mean(students.map((s) => s.curve[i]))
    ),
    classSubjects: Object.fromEntries(
      (students[0]?.subjects ?? []).map((subject, i) => [
        subject.id,
        mean(students.map((s) => s.subjects[i].average)),
      ])
    ),
    students,
  };
}
