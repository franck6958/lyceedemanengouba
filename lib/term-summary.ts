import "server-only";
import { termDays } from "@/lib/lateness";
import type { PortalStudent } from "@/lib/portal";
import { prisma } from "@/lib/prisma";
import { computeReportCards } from "@/lib/report-card";
import { COUNCIL_FIELDS, yearDecisionText } from "@/lib/report-card-fields";
import type { TermSummary } from "@/lib/report-speech";

/** One term of a student in a few figures; null when it has no grade yet. */
export async function getTermSummary(
  student: PortalStudent,
  termId: string
): Promise<TermSummary | null> {
  // The same class as on the results page.
  const enrollment = await prisma.enrollment.findFirst({
    where: { studentId: student.id },
    orderBy: { enrolledAt: "desc" },
    select: {
      student: { select: { gender: true } },
      class: {
        select: {
          id: true,
          name: true,
          schoolYearId: true,
          sectionId: true,
          section: { select: { code: true } },
        },
      },
      schoolYear: {
        select: {
          startDate: true,
          endDate: true,
          terms: {
            select: {
              id: true,
              name: true,
              order: true,
              startsOn: true,
              sectionId: true,
            },
          },
        },
      },
    },
  });
  if (!enrollment) return null;
  const { class: klass, schoolYear } = enrollment;
  const terms = schoolYear.terms.filter((t) => t.sectionId === klass.sectionId);
  if (!terms.some((t) => t.id === termId)) return null;

  const days = termDays(terms, schoolYear, termId);
  const scope = {
    studentId: student.id,
    date: days ?? { gte: schoolYear.startDate, lte: schoolYear.endDate },
  };
  const [cards, remark, absences, lates] = await Promise.all([
    computeReportCards([student.id], klass, termId),
    prisma.reportCardRemark.findFirst({
      where: { studentId: student.id, termId },
    }),
    prisma.absence.findMany({ where: scope, select: { justified: true } }),
    prisma.attendanceRecord.count({ where: { ...scope, late: true } }),
  ]);
  const card = cards?.get(student.id);
  if (!card || card.average === null) return null;

  const before = card.termRecap
    .slice(0, card.termIndex)
    .findLast((a) => a !== null);
  const rows = card.groups.flatMap((g) => g.rows);
  // While grades are still coming in, two sequences would not be compared on
  // the same subjects.
  const comparable = rows.every(
    ({ scores }) => new Set(scores.map((score) => score === null)).size < 2
  );
  const sequences = comparable
    ? card.sequenceRecap
        .slice(card.sequenceOffset, card.sequenceOffset + card.sequences.length)
        .filter((a): a is number => a !== null)
    : [];
  const progress: TermSummary["progress"] =
    before != null
      ? { since: "term", from: before, to: card.average }
      : sequences.length > 1
        ? {
            since: "sequence",
            from: sequences[0],
            to: sequences[sequences.length - 1],
          }
        : null;

  const typed =
    remark && (remark.absenceHours !== null || remark.unjustifiedHours !== null)
      ? {
          unit: "hours" as const,
          // Only the unjustified hours may have been typed.
          count: Number(remark.absenceHours ?? remark.unjustifiedHours),
          unjustified: Number(remark.unjustifiedHours ?? 0),
          inTerm: true,
        }
      : null;
  const decision = card.isLastTerm ? (remark?.decision ?? null) : null;
  const { gender } = enrollment.student;

  return {
    firstName: student.firstName,
    className: klass.name,
    termName: card.termName,
    average: card.average,
    rank: card.rank,
    classSize: card.classSize,
    classAverage: card.classAverage,
    progress,
    subjects: rows
      .flatMap(({ nameFr, nameEn, average }) =>
        average === null ? [] : [{ nameFr, nameEn, average }]
      )
      .sort((a, b) => b.average - a.average),
    absences: typed ?? {
      unit: "days",
      count: absences.length,
      unjustified: absences.filter((a) => !a.justified).length,
      inTerm: days !== null,
    },
    lates: { count: lates, inTerm: days !== null },
    council: remark ? COUNCIL_FIELDS.filter((f) => remark[f]) : [],
    remark: remark?.remark.trim() || null,
    remarkLang: klass.section.code === "EN" ? "en" : "fr",
    decision: decision
      ? {
          fr: yearDecisionText(decision, "fr", gender) ?? decision,
          en: yearDecisionText(decision, "en", gender) ?? decision,
        }
      : null,
  };
}
