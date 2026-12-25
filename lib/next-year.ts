import "server-only";
import type { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";

/** Those who are in a class, repeaters included. */
export const IN_CLASS = {
  status: { in: ["active", "repeating"] },
} satisfies Prisma.EnrollmentWhereInput;

/**
 * The year being closed and the one being prepared. By default the current
 * year; the one before it once the new year has started without a next one, so
 * that late decisions can still be recorded.
 */
export async function getYearPair(establishmentId: string) {
  const years = await prisma.schoolYear.findMany({
    where: { establishmentId },
    orderBy: { startDate: "asc" },
  });
  const current = years.findIndex((y) => y.isCurrent);
  if (current === -1) return null;
  const pairOf = (index: number) => ({
    from: years[index],
    to: years[index + 1] ?? null,
  });
  return {
    ...pairOf(current),
    /** The change of year that has just been made. */
    previous: current > 0 ? pairOf(current - 1) : null,
  };
}

/** The pair that starts with a given year, if it is one of those offered. */
export async function findYearPair(establishmentId: string, fromId?: string) {
  const pair = await getYearPair(establishmentId);
  if (!pair) return null;
  if (fromId && pair.previous?.from.id === fromId) {
    return { ...pair.previous, isPast: true };
  }
  return { from: pair.from, to: pair.to, isPast: false };
}

/** "2026-2027" gives "2027-2028"; any other label is dated by its years. */
export function nextYearLabel(label: string, start: Date, end: Date): string {
  const next = label.replace(/\d{4}/g, (year) => String(Number(year) + 1));
  return next !== label
    ? next
    : `${start.getUTCFullYear() + 1}-${end.getUTCFullYear() + 1}`;
}
