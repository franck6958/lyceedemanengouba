"use server";

import { revalidatePath } from "next/cache";
import { requireActionProfile } from "@/lib/auth/session";
import { getActor } from "@/lib/lesson-book/actor";
import { LESSON_BOOK_ROLES } from "@/lib/lesson-book/rules";
import * as service from "@/lib/lesson-book/service";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";

/** The service decides who may do what; these only open the session. */
async function run<T extends object>(
  action: (
    profile: Awaited<ReturnType<typeof requireActionProfile>>
  ) => Promise<T>
) {
  const result = await action(await requireActionProfile(...LESSON_BOOK_ROLES));
  if ("ok" in result) revalidatePath("/", "layout");
  return result;
}

export async function deleteDraft(id: string) {
  return run((p) => service.deleteDraft(p, id));
}
export async function reviewSessions(
  items: { id: string; version: number }[],
  decision: "visaed" | "returned",
  remark?: string
) {
  return run((p) => service.reviewSessions(p, items, decision, remark));
}
export async function addComment(id: string, text: string) {
  return run((p) => service.addComment(p, id, text));
}
export async function askCorrection(
  id: string,
  reason: string,
  values: unknown
) {
  return run((p) => service.askCorrection(p, id, reason, values));
}
export async function decideCorrection(id: string, accept: boolean) {
  return run((p) => service.decideCorrection(p, id, accept));
}

/** The date a class plans a lesson for; empty = the syllabus's own. Theirs to
 *  set: the teacher of the class, and the lead of the subject. */
export async function planLesson(
  classId: string,
  syllabusLessonId: string,
  date: string
) {
  return run(async (profile) => {
    if (date && !/^20\d\d-\d\d-\d\d$/.test(date)) {
      return { error: "invalid" as const };
    }
    const actor = await getActor(profile);
    const [klass, lesson] = await Promise.all([
      prisma.class.findFirst({
        where: { id: classId, establishmentId: profile.establishmentId },
        select: { level: true, schoolYearId: true },
      }),
      prisma.syllabusLesson.findUnique({
        where: { id: syllabusLessonId },
        select: { module: { select: { syllabus: true } } },
      }),
    ]);
    const syllabus = lesson?.module.syllabus;
    if (
      !klass ||
      !syllabus ||
      syllabus.level !== klass.level ||
      syllabus.schoolYearId !== klass.schoolYearId
    ) {
      return { error: "invalid" as const };
    }
    const teaches = await prisma.staffAssignment.count({
      where: {
        staffId: actor.staffId ?? "",
        classId,
        subjectId: syllabus.subjectId,
      },
    });
    if (
      actor.role !== "enseignant" ||
      (!teaches && !actor.leads.includes(syllabus.subjectId))
    ) {
      return { error: "forbidden" as const };
    }
    const key = { classId, syllabusLessonId };
    if (date) {
      const plannedOn = new Date(date);
      await prisma.progressionItem.upsert({
        where: { classId_syllabusLessonId: key },
        create: { ...key, plannedOn },
        update: { plannedOn },
      });
    } else await prisma.progressionItem.deleteMany({ where: key });
    await logAudit(profile, "plan", "syllabus_lesson", syllabusLessonId, {
      classId,
      date,
    });
    return { ok: true as const };
  });
}
