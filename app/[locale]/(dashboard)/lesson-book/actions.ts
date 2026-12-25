"use server";

import { revalidatePath } from "next/cache";
import { logAudit } from "@/lib/audit";
import { requireActionProfile } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import {
  lessonNoteSchema,
  type LessonNoteValues,
} from "@/lib/validation/lesson-book";

/** Writes a lesson, or changes one of the teacher's own when an id is given. */
export async function saveLessonNote(
  id: string | null,
  values: LessonNoteValues
) {
  const profile = await requireActionProfile("enseignant");
  const parsed = lessonNoteSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };
  const { staffId, establishmentId } = profile;
  const v = parsed.data;

  // Only what they teach, this year.
  const assignment = staffId
    ? await prisma.staffAssignment.findFirst({
        where: {
          staffId,
          classId: v.class_id,
          subjectId: v.subject_id,
          class: { establishmentId, schoolYear: { isCurrent: true } },
        },
      })
    : null;
  if (!staffId || !assignment) return { error: "forbidden" as const };

  const data = {
    classId: v.class_id,
    subjectId: v.subject_id,
    date: new Date(v.date),
    lesson: v.lesson,
    homework: v.homework || null,
    dueDate: v.homework ? new Date(v.due_date) : null,
  };
  let entityId = id;
  if (id) {
    const { count } = await prisma.lessonNote.updateMany({
      where: { id, staffId, establishmentId },
      data,
    });
    if (count === 0) return { error: "not_found" as const };
  } else {
    const note = await prisma.lessonNote.create({
      data: { ...data, staffId, establishmentId },
    });
    entityId = note.id;
  }
  await logAudit(profile, id ? "update" : "create", "lesson_note", entityId!);
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function deleteLessonNote(id: string) {
  const profile = await requireActionProfile("enseignant");
  const { count } = await prisma.lessonNote.deleteMany({
    where: {
      id,
      staffId: profile.staffId ?? "",
      establishmentId: profile.establishmentId,
    },
  });
  if (count === 0) return { error: "not_found" as const };
  await logAudit(profile, "delete", "lesson_note", id);
  revalidatePath("/", "layout");
  return { success: true as const };
}
