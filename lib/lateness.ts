import "server-only";
import { prisma } from "@/lib/prisma";

export type LateTotals = {
  /** Over the current school year. */
  total: number;
  /** Null while the school has not given the dates of its terms. */
  terms: { id: string; name: string; count: number }[] | null;
};

type TermDates = { id: string; name: string; order: number; startsOn: Date | null };

/**
 * The terms whose first day is known, in order; each one runs until the next.
 * Null when they cannot be told apart yet.
 */
export function datedTerms<T extends TermDates>(terms: T[], yearStart: Date) {
  const dated = [...terms]
    .sort((a, b) => a.order - b.order)
    .flatMap((term) => {
      const start = term.startsOn ?? (term.order === 1 ? yearStart : null);
      return start ? [{ ...term, start }] : [];
    });
  return dated.length > 1 || (dated.length === 1 && terms.length === 1)
    ? dated
    : null;
}

/** The days of one term, for a query; null when they are not known. */
export function termDays(
  terms: TermDates[],
  year: { startDate: Date; endDate: Date },
  termId: string
): { gte: Date; lt?: Date; lte?: Date } | null {
  const dated = datedTerms(terms, year.startDate);
  const i = dated?.findIndex((term) => term.id === termId) ?? -1;
  if (!dated || i < 0) return null;
  const next = dated[i + 1];
  return {
    // Days before the first term belong to it.
    gte: i === 0 ? year.startDate : dated[i].start,
    ...(next ? { lt: next.start } : { lte: year.endDate }),
  };
}

/** How many times a student came late, for each term of the current year. */
export async function getLateTotals(studentId: string): Promise<LateTotals> {
  const enrollment = await prisma.enrollment.findFirst({
    where: { studentId, schoolYear: { isCurrent: true } },
    orderBy: { enrolledAt: "desc" },
    select: {
      class: { select: { sectionId: true } },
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
  if (!enrollment) return { total: 0, terms: null };
  const { startDate, endDate, terms } = enrollment.schoolYear;
  const lates = await prisma.attendanceRecord.findMany({
    where: { studentId, late: true, date: { gte: startDate, lte: endDate } },
    select: { date: true },
  });
  const dated = datedTerms(
    terms.filter((t) => t.sectionId === enrollment.class.sectionId),
    startDate
  );
  return {
    total: lates.length,
    terms:
      dated?.map((term, i) => ({
        id: term.id,
        name: term.name,
        count: lates.filter(
          ({ date }) =>
            // Days before the first term belong to it.
            (i === 0 || date >= term.start) &&
            (i === dated.length - 1 || date < dated[i + 1].start)
        ).length,
      })) ?? null,
  };
}
