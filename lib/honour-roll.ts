import "server-only";
import { computeTermRanking } from "@/lib/grades";
import { IN_CLASS } from "@/lib/next-year";
import { prisma } from "@/lib/prisma";
import { isTestPhoto, studentPhotoUrl } from "@/lib/student-photo";

/** What the class council can award, highest first. */
export const DISTINCTIONS = [
  "congratulations",
  "encouragements",
  "honourRoll",
] as const;
export type Distinction = (typeof DISTINCTIONS)[number];

/**
 * Students the class council distinguished for a term, best average first, with
 * the highest award of each. Access must be checked by the caller.
 */
export async function getHonourRoll(classId: string, termId: string) {
  const [remarks, ranking] = await Promise.all([
    prisma.reportCardRemark.findMany({
      where: {
        termId,
        student: { enrollments: { some: { classId, ...IN_CLASS } } },
        OR: DISTINCTIONS.map((d) => ({ [d]: true })),
      },
      select: {
        honourRoll: true,
        encouragements: true,
        congratulations: true,
        student: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            gender: true,
            posterConsent: true,
            photo: { select: { updatedAt: true } },
          },
        },
      },
    }),
    computeTermRanking(classId, termId),
  ]);
  const averageOf = new Map(ranking.map((r) => [r.studentId, r.average]));

  return remarks
    .map(({ student: { photo, ...student }, ...awards }) => {
      const version = photo?.updatedAt.getTime() ?? null;
      return {
        ...student,
        distinction: DISTINCTIONS.find((d) => awards[d])!,
        average: averageOf.get(student.id) ?? null,
        photoUrl: studentPhotoUrl({
          id: student.id,
          gender: student.gender,
          photoVersion: version,
        }),
        testPhoto: isTestPhoto(student.gender, version),
      };
    })
    .sort(
      (a, b) =>
        (b.average ?? -1) - (a.average ?? -1) ||
        a.lastName.localeCompare(b.lastName, "fr")
    );
}
