"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { logAudit } from "@/lib/audit";
import { COUNCIL_ROLES, requireActionProfile } from "@/lib/auth/session";
import { isJpeg } from "@/lib/jpeg";
import {
  excuseTemplate,
  notifyStudentGuardians,
  pushToUsers,
} from "@/lib/notifications";
import { canPortalViewStudent } from "@/lib/portal";
import { prisma } from "@/lib/prisma";
import { refreshAbsenceAlerts } from "@/lib/student-alerts";
import {
  EXCUSE_MAX_BYTES,
  EXCUSE_MAX_LENGTH,
} from "@/lib/validation/absence-excuse";
import { toLocale, type AppLocale } from "@/i18n/routing";

const sendSchema = z.object({
  studentId: z.string().min(1),
  reason: z.string().trim().min(3).max(EXCUSE_MAX_LENGTH),
  days: z.array(z.iso.date()).min(1).max(60),
});

/** A parent explains days of absence of their child. */
export async function sendExcuse(form: FormData) {
  const profile = await requireActionProfile("parent");
  const parsed = sendSchema.safeParse({
    studentId: form.get("studentId"),
    reason: form.get("reason"),
    days: form.getAll("days"),
  });
  if (!parsed.success) return { error: "invalid" as const };
  const { studentId, reason } = parsed.data;
  const days = [...new Set(parsed.data.days)].map((d) => new Date(d));
  if (!(await canPortalViewStudent(profile, studentId))) {
    return { error: "invalid" as const };
  }

  let photo: Uint8Array<ArrayBuffer> | null = null;
  const file = form.get("photo");
  if (file instanceof File && file.size > 0) {
    if (file.size > EXCUSE_MAX_BYTES) return { error: "photo" as const };
    photo = new Uint8Array(await file.arrayBuffer());
    if (!isJpeg(photo)) return { error: "photo" as const };
  }

  const saved = await prisma.$transaction(async (tx) => {
    // Two parents may write at the same time.
    await tx.$queryRaw`SELECT "id" FROM "Student" WHERE "id" = ${studentId} FOR UPDATE`;
    const [absences, taken] = await Promise.all([
      tx.absence.count({
        where: { studentId, justified: false, date: { in: days } },
      }),
      tx.absenceExcuseDay.count({
        where: { studentId, date: { in: days }, excuse: { status: "pending" } },
      }),
    ]);
    if (absences !== days.length || taken > 0) return null;
    // A new explanation replaces a refused one for the same days.
    await tx.absenceExcuseDay.deleteMany({
      where: { studentId, date: { in: days } },
    });
    await tx.absenceExcuse.deleteMany({
      where: { studentId, days: { none: {} } },
    });
    return tx.absenceExcuse.create({
      data: {
        studentId,
        reason,
        photo,
        sentById: profile.id,
        days: { create: days.map((date) => ({ studentId, date })) },
      },
      select: {
        id: true,
        student: { select: { firstName: true, lastName: true } },
      },
    });
  });
  if (!saved) return { error: "changed" as const };

  await logAudit(profile, "create", "absence_excuse", saved.id);
  after(() =>
    pushToUsers(
      { establishmentId: profile.establishmentId, role: "censeur" },
      {
        title: `Absence à vérifier : ${saved.student.lastName} ${saved.student.firstName}`,
        // The reason may be medical: it is not shown on a locked screen.
        body: "Un parent a envoyé une justification.",
        url: "/discipline",
      },
    ),
  );
  revalidatePath("/", "layout");
  return { success: true as const };
}

const answerSchema = z.object({
  id: z.string().min(1),
  accepted: z.boolean(),
  reply: z.string().trim().max(EXCUSE_MAX_LENGTH).optional(),
});

/** The discipline office accepts or refuses an explanation. */
export async function answerExcuse(values: z.infer<typeof answerSchema>) {
  const profile = await requireActionProfile(...COUNCIL_ROLES);
  const parsed = answerSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };
  const { id, accepted } = parsed.data;
  const reply = (!accepted && parsed.data.reply) || null;

  const excuse = await prisma.absenceExcuse.findFirst({
    where: { id, student: { establishmentId: profile.establishmentId } },
    select: {
      studentId: true,
      reason: true,
      days: { select: { date: true }, orderBy: { date: "asc" } },
      student: {
        select: {
          firstName: true,
          lastName: true,
          guardians: {
            select: {
              guardianId: true,
              guardian: {
                select: { userLink: { select: { preferredLocale: true } } },
              },
            },
          },
        },
      },
    },
  });
  if (!excuse) return { error: "invalid" as const };
  const { studentId, student } = excuse;
  const scope = { studentId, date: { in: excuse.days.map((d) => d.date) } };
  const content = (locale: AppLocale) =>
    excuseTemplate(locale, {
      studentName: `${student.lastName} ${student.firstName}`,
      dates: excuse.days.map((d) => d.date.toISOString().slice(0, 10)),
      accepted,
      reply,
    });

  const now = new Date();
  const classIds = await prisma.$transaction(async (tx) => {
    // Only the first of two answers counts.
    const { count } = await tx.absenceExcuse.updateMany({
      where: { id, status: "pending" },
      data: {
        status: accepted ? "accepted" : "refused",
        reply,
        answeredBy: profile.id,
        answeredAt: now,
      },
    });
    if (count === 0) return null;
    if (accepted) {
      await tx.absence.updateMany({
        where: { ...scope, justified: false },
        data: { justified: true, justification: excuse.reason },
      });
      // The day is worked out from these at the next roll call.
      await tx.lessonAttendance.updateMany({
        where: {
          studentId,
          present: false,
          justified: false,
          rollCall: { date: scope.date },
        },
        data: { justified: true, justification: excuse.reason },
      });
    }
    await tx.notification.createMany({
      data: student.guardians.map(({ guardianId, guardian }) => {
        const { subject, body } = content(
          toLocale(guardian.userLink?.preferredLocale),
        );
        return {
          establishmentId: profile.establishmentId,
          event: "absence_recorded" as const,
          channel: "app" as const,
          guardianId,
          studentId,
          subject,
          body,
          status: "sent" as const,
          sentAt: now,
        };
      }),
    });
    const absences = await tx.absence.findMany({
      where: scope,
      distinct: ["classId"],
      select: { classId: true },
    });
    return absences.map((a) => a.classId);
  });
  if (!classIds) return { error: "answered" as const };

  await logAudit(profile, accepted ? "accept" : "refuse", "absence_excuse", id);
  after(() =>
    Promise.all([
      notifyStudentGuardians(
        profile.establishmentId,
        studentId,
        "absence_recorded",
        content,
        { pushOnly: true, inBell: true },
      ),
      ...classIds.map((classId) => refreshAbsenceAlerts(classId)),
    ]),
  );
  revalidatePath("/", "layout");
  return { success: true as const };
}
