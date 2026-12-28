"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { toLocale } from "@/i18n/routing";
import { logAudit } from "@/lib/audit";
import { requireActionProfile } from "@/lib/auth/session";
import {
  createExam,
  noteReading,
  orderExamPages,
  removeExamPage,
  sendExam,
  updateExam,
} from "@/lib/briefcase/exam-service";
import { ownsBriefcase } from "@/lib/briefcase/service";
import { localName } from "@/lib/names";
import {
  examTemplate,
  type NotificationLocale,
  notifyStudentGuardians,
} from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { trashExam } from "@/lib/trash";
import {
  examPartSchema,
  type ExamValues,
  examValuesSchema,
  type SendingValues,
  sendingSchema,
} from "@/lib/validation/briefcase";

async function teacher() {
  const profile = await requireActionProfile("enseignant");
  return ownsBriefcase(profile) ? profile : null;
}
const INVALID = { error: "invalid" as const };

/** Files a new exam, or changes how one is filed. */
export async function saveExam(id: string | null, values: ExamValues) {
  const profile = await teacher();
  const parsed = examValuesSchema.safeParse(values);
  if (!profile || !parsed.success) return INVALID;
  if (id === null) {
    const made = await createExam(profile, parsed.data);
    if ("id" in made) {
      await logAudit(profile, "create", "exam", made.id, {});
      revalidatePath("/", "layout");
    }
    return made;
  }
  const result = await updateExam(profile, String(id), parsed.data);
  if ("error" in result) return result;
  revalidatePath("/", "layout");
  return { id: String(id) };
}

export async function deleteExamPage(examId: string, pageId: string) {
  const profile = await teacher();
  if (!profile) return INVALID;
  return removeExamPage(profile, String(examId), String(pageId));
}

export async function sortExamPages(examId: string, part: unknown, ids: unknown) {
  const profile = await teacher();
  const parsed = z
    .object({ part: examPartSchema, ids: z.array(z.string().max(40)).max(200) })
    .safeParse({ part, ids });
  if (!profile || !parsed.success) return INVALID;
  return orderExamPages(profile, String(examId), parsed.data.part, parsed.data.ids);
}

/** To the trash: the parents it was sent to no longer see it. */
export async function deleteExam(
  id: string
): Promise<{ ok: true } | { error: "gone" }> {
  const profile = await teacher();
  if (!profile || !(await trashExam(profile, String(id)))) {
    return { error: "gone" as const };
  }
  await logAudit(profile, "delete", "exam", String(id), {});
  revalidatePath("/", "layout");
  return { ok: true as const };
}

export async function sendExamToParents(id: string, values: SendingValues) {
  const profile = await teacher();
  const parsed = sendingSchema.safeParse(values);
  if (!profile || !parsed.success) return INVALID;
  const examId = String(id);
  const result = await sendExam(profile, examId, parsed.data);
  if ("error" in result) return result;
  await logAudit(profile, result.first ? "send" : "update", "exam", examId, {});
  if (result.first) await tellParents(profile.establishmentId, examId);
  revalidatePath("/", "layout");
  return result;
}

/** The bell at once; e-mails and alerts leave once the teacher has the answer,
 *  a few families at a time. Never an SMS: each one is paid for. */
async function tellParents(establishmentId: string, examId: string) {
  const exam = await prisma.exam.findUniqueOrThrow({
    where: { id: examId },
    select: {
      title: true,
      subject: { select: { nameFr: true, nameEn: true } },
      families: {
        select: {
          student: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              guardians: {
                where: { guardian: { userLink: { isNot: null } } },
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
      },
    },
  });
  const pupils = exam.families
    .map((f) => f.student)
    .filter((s) => s.guardians.length > 0);
  const content = (s: (typeof pupils)[number], locale: NotificationLocale) =>
    examTemplate(locale, {
      studentName: `${s.lastName} ${s.firstName}`,
      title: exam.title,
      subject: localName(exam.subject, locale),
    });
  const href = (studentId: string) => `/me/exams/${examId}?child=${studentId}`;
  const sentAt = new Date();
  await prisma.notification.createMany({
    data: pupils.flatMap((s) =>
      s.guardians.map(({ guardianId, guardian }) => ({
        establishmentId,
        event: "exam_sent" as const,
        channel: "app" as const,
        guardianId,
        studentId: s.id,
        href: href(s.id),
        ...content(s, toLocale(guardian.userLink?.preferredLocale)),
        status: "sent" as const,
        sentAt,
      }))
    ),
  });
  after(async () => {
    for (let i = 0; i < pupils.length; i += 5) {
      await Promise.all(
        pupils.slice(i, i + 5).map((s) =>
          notifyStudentGuardians(
            establishmentId,
            s.id,
            "exam_sent",
            (locale) => content(s, locale),
            { inBell: true, noSms: true, url: href(s.id) }
          )
        )
      );
    }
  });
}

/** A parent has the exam of their child on screen. */
export async function openedExam(examId: string, studentId: string) {
  const profile = await requireActionProfile("parent");
  await noteReading(profile, String(examId), String(studentId));
}
