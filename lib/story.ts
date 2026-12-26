import "server-only";
import { cache } from "react";
import { getReportCardSendDates } from "@/lib/class-report-cards";
import { mentionForAverage } from "@/lib/mentions";
import { prisma } from "@/lib/prisma";
import { computeReportCards } from "@/lib/report-card";
import {
  COUNCIL_FIELDS,
  yearDecisionText,
  type CouncilField,
} from "@/lib/report-card-fields";
import { routing, type AppLocale } from "@/i18n/routing";
import { localName, periodName } from "@/lib/names";

/** The pass mark, and the lowest mark that is worth a mention. */
const PASS = 10;
/** Subjects named at most on one page. */
const NAMED = 3;

export type StorySubject = { name: string; average: number };

/** A term told in pictures. What is not known is null, and its page left out. */
export type Story = {
  termName: string;
  className: string;
  average: number;
  /** Only from the pass mark up. */
  mention: string | null;
  rank: number | null;
  classSize: number;
  /** Averages by sequence of the year up to this term. */
  curve: (number | null)[];
  /** Compared with the term before, or with the first sequence of the year. */
  change: { from: "term" | "sequence"; value: number } | null;
  best: StorySubject[];
  toImprove: StorySubject[];
  attendance:
    | { unit: "hours" | "days"; total: number; unjustified: number }
    | null;
  council: {
    remark: string;
    decisions: CouncilField[];
    yearDecision: string | null;
  } | null;
};

const latestEnrollment = cache((studentId: string) =>
  prisma.enrollment.findFirst({
    where: { studentId },
    orderBy: { enrolledAt: "desc" },
    select: {
      classId: true,
      class: {
        select: {
          id: true,
          name: true,
          schoolYearId: true,
          sectionId: true,
          section: { select: { code: true } },
        },
      },
      schoolYear: { select: { startDate: true, endDate: true } },
      student: { select: { gender: true } },
    },
  })
);

/**
 * Terms whose report card the school has sent, to the whole class or for this
 * student alone, in order. Until then, families must not learn from a story
 * what the class council is still deciding.
 */
export const getPublishedTerms = cache(async (studentId: string) => {
  const enrollment = await latestEnrollment(studentId);
  if (!enrollment) return [];
  const { class: klass, schoolYear } = enrollment;
  const [terms, sent, own] = await Promise.all([
    prisma.term.findMany({
      where: { schoolYearId: klass.schoolYearId, sectionId: klass.sectionId },
      select: { id: true, name: true },
      orderBy: { order: "asc" },
    }),
    getReportCardSendDates(klass.id),
    prisma.notification.findMany({
      where: {
        studentId,
        event: "results_published",
        createdAt: { gte: schoolYear.startDate },
      },
      distinct: ["subject"],
      select: { subject: true },
    }),
  ]);
  return terms.filter(
    ({ id, name }) =>
      sent.has(id) ||
      // The title of the message ends with the term: see resultsTemplate.
      own.some(({ subject }) =>
        routing.locales.some((l) =>
          subject?.endsWith(`(${periodName(name, l)})`)
        )
      )
  );
});

const hundredths = (value: number) => Math.round(value * 100) / 100;

/** The figures are those of the report card. Access must be checked by the
 *  caller. Null when the term is not published or has no grades. */
export async function getStory(
  studentId: string,
  termId: string,
  locale: AppLocale
): Promise<Story | null> {
  const [enrollment, published] = await Promise.all([
    latestEnrollment(studentId),
    getPublishedTerms(studentId),
  ]);
  if (!enrollment || !published.some((term) => term.id === termId)) return null;
  const { class: klass, schoolYear, student } = enrollment;
  const thisYear = {
    studentId,
    date: { gte: schoolYear.startDate, lte: schoolYear.endDate },
  };

  const [cards, remark, absences, rollCalls] = await Promise.all([
    computeReportCards([studentId], klass, termId),
    prisma.reportCardRemark.findUnique({
      where: { studentId_termId: { studentId, termId } },
    }),
    prisma.absence.findMany({
      where: thisYear,
      select: { justified: true },
    }),
    prisma.attendanceRecord.count({ where: thisYear }),
  ]);
  const card = cards?.get(studentId);
  if (!card || card.average === null) return null;

  const curve = card.sequenceRecap.slice(
    0,
    card.sequenceOffset + card.sequences.length
  );
  const before = card.termRecap[card.termIndex - 1] ?? null;
  const sequences = curve.filter((v): v is number => v !== null);
  const change =
    before !== null
      ? {
          from: "term" as const,
          value: hundredths(hundredths(card.average) - hundredths(before)),
        }
      : sequences.length > 1
        ? {
            from: "sequence" as const,
            value: hundredths(
              hundredths(sequences.at(-1)!) - hundredths(sequences[0])
            ),
          }
        : null;

  const graded = card.groups
    .flatMap((group) => group.rows)
    .flatMap((row): StorySubject[] =>
      row.average === null
        ? []
        : [
            {
              name: localName(row, locale),
              average: row.average,
            },
          ]
    )
    .sort((a, b) => b.average - a.average);

  // The hours of the report card; otherwise the days of the roll call, which
  // say nothing as long as it was never taken.
  const hours = remark?.absenceHours ?? null;
  const unjustifiedHours = remark?.unjustifiedHours ?? null;
  const attendance: Story["attendance"] =
    hours !== null || unjustifiedHours !== null
      ? {
          unit: "hours",
          total: Number(hours ?? unjustifiedHours),
          unjustified: Number(unjustifiedHours ?? 0),
        }
      : rollCalls > 0 || absences.length > 0
        ? {
            unit: "days",
            total: absences.length,
            unjustified: absences.filter((a) => !a.justified).length,
          }
        : null;

  const decisions = remark ? COUNCIL_FIELDS.filter((f) => remark[f]) : [];
  const yearDecision = yearDecisionText(
    remark?.decision ?? null,
    locale,
    student.gender
  );

  return {
    termName: periodName(card.termName, locale),
    className: klass.name,
    average: card.average,
    mention:
      card.average >= PASS ? mentionForAverage(card.average, locale) : null,
    rank: card.rank,
    classSize: card.classSize,
    curve,
    change,
    best: graded.slice(0, NAMED),
    toImprove: graded
      .filter((s) => s.average < PASS)
      .reverse()
      .slice(0, NAMED),
    attendance,
    council:
      remark && (remark.remark || decisions.length > 0 || yearDecision)
        ? { remark: remark.remark, decisions, yearDecision }
        : null,
  };
}
