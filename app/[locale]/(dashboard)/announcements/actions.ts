"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { actionFailed } from "@/lib/action-error";
import { prisma } from "@/lib/prisma";
import {
  requireActionProfile,
  INTERNAL_ROLES,
  type SessionProfile,
} from "@/lib/auth/session";
import { manageableAnnouncements } from "@/lib/announcements";
import type { UserRole } from "@/lib/generated/prisma/client";
import { logAudit } from "@/lib/audit";
import { trashAnnouncement } from "@/lib/trash";
import {
  notifyGuardiansOfStudents,
  announcementTemplate,
  pushToUsers,
} from "@/lib/notifications";
import {
  announcementEditSchema,
  announcementSchema,
  type AnnouncementEditValues,
  type AnnouncementValues,
} from "@/lib/validation/announcements";

type Audience = {
  role: UserRole | null;
  classId: string | null;
  sectionId: string | null;
};

/** Best-effort e-mail, SMS and phone alerts to everyone an announcement is
 *  for. Those aimed at internal staff roles leave guardians out. */
async function alertReaders(
  profile: SessionProfile,
  {
    title,
    body,
    role,
    classId,
    sectionId,
  }: Audience & { title: string; body: string }
) {
  const STAFF_ROLES = [
    "super_admin",
    "direction",
    "censeur",
    "enseignant",
    "intendant",
  ];
  let studentIds: string[] = [];
  if (classId) {
    const rows = await prisma.enrollment.findMany({
      where: { classId },
      select: { studentId: true },
    });
    studentIds = rows.map((r) => r.studentId);
  } else if (sectionId) {
    const rows = await prisma.enrollment.findMany({
      where: {
        class: { sectionId },
        schoolYear: { isCurrent: true },
      },
      select: { studentId: true },
    });
    studentIds = rows.map((r) => r.studentId);
  } else if (!role || !STAFF_ROLES.includes(role)) {
    const rows = await prisma.student.findMany({
      where: { establishmentId: profile.establishmentId },
      select: { id: true },
    });
    studentIds = rows.map((r) => r.id);
  }

  studentIds = [...new Set(studentIds)];
  const { establishmentId } = profile;
  const forFamilies = !role || role === "parent" || role === "eleve";
  await Promise.all([
    notifyGuardiansOfStudents(
      establishmentId,
      studentIds,
      "announcement_published",
      (locale) => announcementTemplate(locale, { title, body }),
      null,
      { url: "/me/announcements" }
    ),
    // Parents not linked to a child yet are missed above.
    !classId && !sectionId && forFamilies
      ? pushToUsers(
          {
            establishmentId,
            role: "parent",
            OR: [
              { guardianId: null },
              { guardian: { students: { none: {} } } },
            ],
          },
          { title, body, url: "/me/announcements" }
        )
      : null,
    classId || sectionId || !role || role === "eleve"
      ? pushToUsers(
          {
            establishmentId,
            role: "eleve",
            ...(classId || sectionId
              ? { studentId: { in: studentIds } }
              : {}),
          },
          { title, body, url: "/me/announcements" }
        )
      : null,
    !classId && !sectionId && (!role || INTERNAL_ROLES.includes(role))
      ? pushToUsers(
          {
            establishmentId,
            id: { not: profile.id },
            role: role ?? { in: INTERNAL_ROLES },
          },
          { title, body, url: "/announcements" }
        )
      : null,
    !classId && !sectionId && (!role || role === "intendant")
      ? pushToUsers(
          { establishmentId, role: "intendant" },
          { title, body, url: "/me/announcements" }
        )
      : null,
  ]);
}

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
    return actionFailed(error);
  }

  await logAudit(profile, "create", "announcement", announcementId);

  // Sent once the author has their answer: a whole school takes a while.
  const { title, body, role, class_id, section_id } = parsed.data;
  after(() =>
    alertReaders(profile, {
      title,
      body,
      role: role || null,
      classId: class_id || null,
      sectionId: section_id || null,
    })
  );

  revalidatePath("/", "layout");
  return { success: true as const };
}

async function findManageable(profile: SessionProfile, id: string) {
  const announcement = await prisma.announcement.findFirst({
    where: { id, establishmentId: profile.establishmentId },
  });
  if (!announcement) return { error: "gone" as const };
  const allowed = await manageableAnnouncements(profile, [announcement]);
  return allowed.has(id) ? { announcement } : { error: "forbidden" as const };
}

export async function updateAnnouncement(
  id: string,
  values: AnnouncementEditValues
) {
  const profile = await requireActionProfile(...INTERNAL_ROLES);
  const parsed = announcementEditSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };
  const found = await findManageable(profile, id);
  if (found.error) return { error: found.error };

  const { title, body, notify } = parsed.data;
  const now = new Date();
  const { count } = await prisma.announcement.updateMany({
    where: { id },
    data: { title, body, editedAt: now, ...(notify ? { alertedAt: now } : {}) },
  });
  if (count === 0) return { error: "gone" as const };

  const { role, classId, sectionId, title: oldTitle } = found.announcement;
  await logAudit(profile, "update", "announcement", id, {
    old_title: oldTitle,
    notified: notify,
  });
  if (notify) {
    after(() =>
      alertReaders(profile, {
        title: `Correction : ${title}`,
        body,
        role,
        classId,
        sectionId,
      })
    );
  }
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function deleteAnnouncement(id: string) {
  const profile = await requireActionProfile(...INTERNAL_ROLES);
  const found = await findManageable(profile, id);
  if (found.error) return { error: found.error };

  if (!(await trashAnnouncement(profile, id))) return { error: "gone" as const };
  await logAudit(profile, "delete", "announcement", id, {
    title: found.announcement.title,
  });
  revalidatePath("/", "layout");
  return { success: true as const };
}
