import "server-only";
import { IN_CLASS } from "@/lib/next-year";
import { prisma } from "@/lib/prisma";

/**
 * How many students are enrolled this school year, for the public home page:
 * the same count as the staff pages, and nothing about who they are. Null when
 * the database is unreachable: the home page must still render.
 */
export async function getPublicStudentCount(): Promise<number | null> {
  return prisma.enrollment
    .count({ where: { ...IN_CLASS, schoolYear: { isCurrent: true } } })
    .catch((error) => {
      console.error("Could not count the enrolled students", error);
      return null;
    });
}
