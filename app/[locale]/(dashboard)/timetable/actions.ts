"use server";

import { revalidatePath } from "next/cache";
import { actionFailed } from "@/lib/action-error";
import { schoolToday } from "@/lib/attendance";
import { prisma } from "@/lib/prisma";
import { requireActionProfile, ADMIN_ROLES } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { findLessonConflict } from "@/lib/timetable";
import { trashLesson } from "@/lib/trash";
import { lessonSchema, type LessonValues } from "@/lib/validation/timetable";

export async function createLesson(values: LessonValues) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = lessonSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  const cls = await prisma.class.findFirst({
    where: {
      id: parsed.data.class_id,
      establishmentId: profile.establishmentId,
    },
    select: {
      id: true,
      classSubjects: {
        where: { subjectId: parsed.data.subject_id },
        select: { subjectId: true },
      },
    },
  });
  if (!cls || cls.classSubjects.length === 0) {
    return { error: "forbidden" as const };
  }

  const staffId = parsed.data.staff_id || null;
  if (staffId) {
    const known = await prisma.staff.count({
      where: { id: staffId, establishmentId: profile.establishmentId },
    });
    if (known === 0) return { error: "forbidden" as const };
  }

  const conflict = await findLessonConflict({
    classId: parsed.data.class_id,
    staffId,
    room: parsed.data.room || null,
    dayOfWeek: parsed.data.day_of_week,
    startTime: parsed.data.start_time,
    endTime: parsed.data.end_time,
  });
  if (conflict) return { error: "conflict" as const, conflict };

  let lessonId: string;
  let assigned = 0;
  try {
    const create = prisma.lesson.create({
      data: {
        establishmentId: profile.establishmentId,
        classId: parsed.data.class_id,
        subjectId: parsed.data.subject_id,
        staffId,
        dayOfWeek: parsed.data.day_of_week,
        startTime: parsed.data.start_time,
        endTime: parsed.data.end_time,
        room: parsed.data.room || null,
        // Past weeks keep the hours they had.
        validFrom: new Date(schoolToday()),
      },
    });
    if (staffId) {
      // Teaching the lesson gives access to its grades and roll calls.
      const [lesson, { count }] = await prisma.$transaction([
        create,
        prisma.staffAssignment.createMany({
          data: {
            staffId,
            subjectId: parsed.data.subject_id,
            classId: parsed.data.class_id,
          },
          skipDuplicates: true,
        }),
      ]);
      lessonId = lesson.id;
      assigned = count;
    } else {
      lessonId = (await create).id;
    }
  } catch (error) {
    return actionFailed(error);
  }

  await logAudit(profile, "create", "lesson", lessonId);
  if (staffId && assigned > 0) {
    await logAudit(profile, "create", "staff_assignment", staffId, {
      subject_id: parsed.data.subject_id,
      class_id: parsed.data.class_id,
    });
  }
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function deleteLesson(lessonId: string) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  if (!(await trashLesson(profile, lessonId))) {
    return { error: "not_found" as const };
  }
  await logAudit(profile, "delete", "lesson", lessonId);
  revalidatePath("/", "layout");
  return { success: true as const };
}
