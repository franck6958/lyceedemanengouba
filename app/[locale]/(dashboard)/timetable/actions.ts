"use server";

import { revalidatePath } from "next/cache";
import { schoolToday } from "@/lib/attendance";
import { prisma } from "@/lib/prisma";
import { requireActionProfile, REGISTRAR_ROLES } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { findLessonConflict } from "@/lib/timetable";
import { lessonSchema, type LessonValues } from "@/lib/validation/timetable";

export async function createLesson(values: LessonValues) {
  const profile = await requireActionProfile(...REGISTRAR_ROLES);
  const parsed = lessonSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  const cls = await prisma.class.findFirst({
    where: {
      id: parsed.data.class_id,
      establishmentId: profile.establishmentId,
    },
    select: { id: true },
  });
  if (!cls) return { error: "forbidden" as const };

  const conflict = await findLessonConflict({
    classId: parsed.data.class_id,
    staffId: parsed.data.staff_id || null,
    room: parsed.data.room || null,
    dayOfWeek: parsed.data.day_of_week,
    startTime: parsed.data.start_time,
    endTime: parsed.data.end_time,
  });
  if (conflict) return { error: "conflict" as const, conflict };

  let lessonId: string;
  try {
    const lesson = await prisma.lesson.create({
      data: {
        establishmentId: profile.establishmentId,
        classId: parsed.data.class_id,
        subjectId: parsed.data.subject_id,
        staffId: parsed.data.staff_id || null,
        dayOfWeek: parsed.data.day_of_week,
        startTime: parsed.data.start_time,
        endTime: parsed.data.end_time,
        room: parsed.data.room || null,
        // Past weeks keep the hours they had.
        validFrom: new Date(schoolToday()),
      },
    });
    lessonId = lesson.id;
  } catch (error) {
    return { error: error instanceof Error ? error.message : "unknown" };
  }

  await logAudit(profile, "create", "lesson", lessonId);
  revalidatePath(`/timetable/class/${parsed.data.class_id}`);
  return { success: true as const };
}

export async function deleteLesson(lessonId: string) {
  const profile = await requireActionProfile(...REGISTRAR_ROLES);
  const lesson = await prisma.lesson.findFirst({
    where: { id: lessonId, establishmentId: profile.establishmentId },
  });
  if (!lesson) return { error: "not_found" as const };

  // The lesson book still counts the hours of the weeks it was given in.
  const yesterday = new Date(Date.parse(schoolToday()) - 86_400_000);
  const past = {
    establishmentId: lesson.establishmentId,
    classId: lesson.classId,
    subjectId: lesson.subjectId,
    staffId: lesson.staffId,
    dayOfWeek: lesson.dayOfWeek,
    startTime: lesson.startTime,
    endTime: lesson.endTime,
    validFrom: lesson.validFrom,
  };
  await prisma.$transaction([
    ...(!lesson.validFrom || lesson.validFrom <= yesterday
      ? [prisma.pastLesson.create({ data: { ...past, validTo: yesterday } })]
      : []),
    prisma.lesson.delete({ where: { id: lessonId } }),
  ]);
  await logAudit(profile, "delete", "lesson", lessonId);
  revalidatePath(`/timetable/class/${lesson.classId}`);
  return { success: true as const };
}
