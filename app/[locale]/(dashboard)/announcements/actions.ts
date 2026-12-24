"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireActionProfile, INTERNAL_ROLES } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import {
  notifyGuardiansOfStudents,
  announcementTemplate,
  pushToUsers,
} from "@/lib/notifications";
import {
  announcementSchema,
  type AnnouncementValues,
} from "@/lib/validation/announcements";

export async function createAnnouncement(values: AnnouncementValues) {
  const profile = await requireActionProfile(...INTERNAL_ROLES);
  const parsed = announcementSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  let announcementId: string;
  try {
    const announcement = await prisma.announcement.create({
      data: {
        establishmentId: profile.establishmentId,
        authorId: profile.staffId,
        title: parsed.data.title,
        body: parsed.data.body,
        sectionId: parsed.data.section_id || null,
        classId: parsed.data.class_id || null,
        role: parsed.data.role || null,
      },
    });
    announcementId = announcement.id;
  } catch (error) {
    return { error: error instanceof Error ? error.message : "unknown" };
  }

  await logAudit(profile, "create", "announcement", announcementId);

  // Notify guardians of the targeted audience (best-effort). Announcements
  // aimed only at internal staff roles do not notify guardians.
  const STAFF_ROLES = [
    "super_admin",
    "direction",
    "censeur",
    "secretariat",
    "enseignant",
  ];
  let studentIds: string[] = [];
  if (parsed.data.class_id) {
    const rows = await prisma.enrollment.findMany({
      where: { classId: parsed.data.class_id },
      select: { studentId: true },
    });
    studentIds = rows.map((r) => r.studentId);
  } else if (parsed.data.section_id) {
    const rows = await prisma.enrollment.findMany({
      where: { class: { sectionId: parsed.data.section_id } },
      select: { studentId: true },
    });
    studentIds = rows.map((r) => r.studentId);
  } else if (!parsed.data.role || !STAFF_ROLES.includes(parsed.data.role)) {
    const rows = await prisma.student.findMany({
      where: { establishmentId: profile.establishmentId },
      select: { id: true },
    });
    studentIds = rows.map((r) => r.id);
  }

  studentIds = [...new Set(studentIds)];
  if (studentIds.length > 0) {
    await notifyGuardiansOfStudents(
      profile.establishmentId,
      studentIds,
      "announcement_published",
      (locale) =>
        announcementTemplate(locale, {
          title: parsed.data.title,
          body: parsed.data.body,
        })
    );
  }

  // Guardians were alerted above; this is for pupils and staff.
  const { title, body, role, class_id, section_id } = parsed.data;
  after(() =>
    pushToUsers(
      {
        establishmentId: profile.establishmentId,
        id: { not: profile.id },
        AND: [
          { role: { not: "parent" } },
          class_id || section_id
            ? { studentId: { in: studentIds } }
            : role
              ? { role }
              : {},
        ],
      },
      { title, body }
    )
  );

  revalidatePath("/", "layout");
  return { success: true as const };
}
