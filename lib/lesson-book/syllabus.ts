import "server-only";
import { logAudit } from "@/lib/audit";
import type { SessionProfile } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import type { SyllabusImport } from "@/lib/validation/lesson-book";

export type ImportResult =
  | { ok: true; lessons: number }
  | { error: "invalid" | "duplicate"; numbers?: string }
  /** Lessons sessions already point to can't disappear. */
  | { error: "inUse"; numbers: string };

/**
 * Writes a syllabus from its file. A second import corrects the first: a lesson
 * keeps its number, so the sessions already written stay on it.
 */
export async function importSyllabus(
  profile: SessionProfile,
  v: SyllabusImport
): Promise<ImportResult> {
  const [year, subject] = await Promise.all([
    prisma.schoolYear.findFirst({
      where: { establishmentId: profile.establishmentId, isCurrent: true },
    }),
    prisma.subject.findFirst({
      where: { id: v.subjectId, establishmentId: profile.establishmentId },
    }),
  ]);
  if (!year || !subject) return { error: "invalid" };
  const classes = await prisma.class.count({
    where: {
      schoolYearId: year.id,
      level: v.level,
      sectionId: subject.sectionId,
    },
  });
  if (!classes) return { error: "invalid" };

  const numbers = v.rows.map((r) => r.number);
  const twice = numbers.filter((n, i) => numbers.indexOf(n) !== i);
  if (twice.length > 0) {
    return { error: "duplicate", numbers: [...new Set(twice)].join(", ") };
  }
  const key = {
    schoolYearId: year.id,
    subjectId: v.subjectId,
    level: v.level,
  };
  const result = await prisma.$transaction(
    async (db): Promise<ImportResult & { id?: string }> => {
      const syllabus = await db.syllabus.upsert({
        where: { schoolYearId_subjectId_level: key },
        create: {
          ...key,
          establishmentId: profile.establishmentId,
          entry: v.entry,
          source: v.source || null,
        },
        // Changed: to be confirmed again.
        update: { entry: v.entry, source: v.source || null, validatedAt: null },
      });
      const before = await db.syllabusLesson.findMany({
        where: { module: { syllabusId: syllabus.id } },
        select: { id: true, number: true, _count: { select: { notes: true } } },
      });
      const gone = before.filter((l) => !numbers.includes(l.number));
      const used = gone.filter((l) => l._count.notes > 0);
      if (used.length > 0) {
        return { error: "inUse", numbers: used.map((l) => l.number).join(", ") };
      }
      await db.syllabusLesson.deleteMany({
        where: { id: { in: gone.map((l) => l.id) } },
      });
      const modules = new Map<number, string>();
      for (const r of v.rows) {
        if (modules.has(r.module)) continue;
        const data = {
          title: r.moduleTitle,
          situationFamily: r.situationFamily || null,
        };
        const saved = await db.syllabusModule.upsert({
          where: {
            syllabusId_order: { syllabusId: syllabus.id, order: r.module },
          },
          create: { syllabusId: syllabus.id, order: r.module, ...data },
          update: data,
        });
        modules.set(r.module, saved.id);
      }
      const known = new Map(before.map((l) => [l.number, l.id]));
      for (const r of v.rows) {
        const data = {
          moduleId: modules.get(r.module)!,
          number: r.number,
          title: r.title,
          isPractical: r.isPractical,
          plannedHours: r.plannedHours,
          sequenceRank: r.sequenceRank,
          plannedOn: r.plannedOn ? new Date(r.plannedOn) : null,
          context: r.context || null,
          expectedAction: r.expectedAction || null,
          resources: r.resources || null,
        };
        const id = known.get(r.number);
        if (id) await db.syllabusLesson.update({ where: { id }, data });
        else await db.syllabusLesson.create({ data });
      }
      await db.syllabusModule.deleteMany({
        where: { syllabusId: syllabus.id, lessons: { none: {} } },
      });
      return { ok: true, lessons: v.rows.length, id: syllabus.id };
    },
    { timeout: 30_000 }
  );
  if ("ok" in result) {
    await logAudit(profile, "import", "syllabus", result.id!, {
      ...key,
      lessons: result.lessons,
    });
  }
  return result;
}
