"use server";

import { revalidatePath } from "next/cache";
import { requireActionProfile } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { CALENDAR_ROLES } from "@/lib/events";
import { prisma } from "@/lib/prisma";
import {
  schoolEventSchema,
  type SchoolEventValues,
} from "@/lib/validation/events";

/** Creates an exam or a council, or changes it when an id is given. */
export async function saveEvent(id: string | null, values: SchoolEventValues) {
  const profile = await requireActionProfile(...CALENDAR_ROLES);
  const parsed = schoolEventSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };
  const { establishmentId } = profile;
  const v = parsed.data;

  const [klass, section] = await Promise.all([
    v.class_id
      ? prisma.class.findFirst({ where: { id: v.class_id, establishmentId } })
      : null,
    v.section_id
      ? prisma.section.findFirst({
          where: { id: v.section_id, establishmentId },
        })
      : null,
  ]);
  if ((v.class_id && !klass) || (v.section_id && !section)) {
    return { error: "invalid" as const };
  }

  const data = {
    kind: v.kind,
    title: v.title,
    startDate: new Date(v.start_date),
    endDate: new Date(v.end_date),
    startTime: v.start_time || null,
    endTime: v.end_time || null,
    room: v.room || null,
    note: v.note || null,
    classId: klass?.id ?? null,
    sectionId: klass ? null : (section?.id ?? null),
  };
  let entityId = id;
  if (id) {
    const { count } = await prisma.schoolEvent.updateMany({
      where: { id, establishmentId },
      data,
    });
    if (count === 0) return { error: "not_found" as const };
  } else {
    const event = await prisma.schoolEvent.create({
      data: { ...data, establishmentId },
    });
    entityId = event.id;
  }

  await logAudit(profile, id ? "update" : "create", "school_event", entityId!);
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function deleteEvent(id: string) {
  const profile = await requireActionProfile(...CALENDAR_ROLES);
  const { count } = await prisma.schoolEvent.deleteMany({
    where: { id, establishmentId: profile.establishmentId },
  });
  if (count === 0) return { error: "not_found" as const };
  await logAudit(profile, "delete", "school_event", id);
  revalidatePath("/", "layout");
  return { success: true as const };
}
