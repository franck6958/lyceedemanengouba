"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { INTERNAL_ROLES, requireActionProfile } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import {
  canPrintClassReportCards,
  getPrintableTerms,
  REPORT_CARDS_SENT,
} from "@/lib/class-report-cards";
import { computeReportCards } from "@/lib/report-card";
import {
  notifyStudentGuardians,
  resultsTemplate,
  type NotificationLocale,
} from "@/lib/notifications";
import { toLocale } from "@/i18n/routing";

/** Tells the parents of a class that the report cards of a term are ready.
 *  They open the PDF from their own space. */
export async function sendClassReportCards(classId: string, termId: string) {
  const profile = await requireActionProfile(...INTERNAL_ROLES);

  const klass = await prisma.class.findFirst({
    where: { id: String(classId), establishmentId: profile.establishmentId },
  });
  if (!klass) return { error: "not_found" as const };
  if (!canPrintClassReportCards(profile, klass)) {
    return { error: "forbidden" as const };
  }
  const term = (await getPrintableTerms(klass)).find((t) => t.id === termId);
  if (!term) return { error: "not_found" as const };

  const enrollments = await prisma.enrollment.findMany({
    where: { classId: klass.id, status: { in: ["active", "repeating"] } },
    select: {
      student: {
        select: {
          id: true,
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
  const cards = await computeReportCards(
    enrollments.map((e) => e.student.id),
    klass,
    term.id
  );
  // A pupil without a single grade has nothing to show yet.
  const students = enrollments
    .map((e) => e.student)
    .filter((s) => cards?.get(s.id)?.average != null);

  const content = (
    student: (typeof students)[number],
    locale: NotificationLocale
  ) => {
    const card = cards!.get(student.id)!;
    return resultsTemplate(locale, {
      studentName: `${student.lastName} ${student.firstName}`,
      termName: term.name,
      average: card.average,
      rank: card.rank,
      classSize: card.classSize,
    });
  };

  // Only a parent with an account can open the report card.
  const reached = students.filter((s) =>
    s.guardians.some((g) => g.guardian.userLink)
  );
  if (reached.length === 0) return { error: "no_parent" as const };

  const sentAt = new Date();
  await prisma.notification.createMany({
    data: reached.flatMap((student) =>
      student.guardians.flatMap(({ guardianId, guardian }) =>
        guardian.userLink
          ? {
              establishmentId: profile.establishmentId,
              event: "results_published" as const,
              channel: "app" as const,
              guardianId,
              studentId: student.id,
              ...content(
                student,
                toLocale(guardian.userLink.preferredLocale)
              ),
              status: "sent" as const,
              sentAt,
            }
          : []
      )
    ),
  });
  await logAudit(profile, "send", REPORT_CARDS_SENT, klass.id, {
    term_id: term.id,
    students: reached.length,
  });

  // E-mail, SMS and push can be slow: they leave once the teacher has the
  // answer, a few pupils at a time.
  after(async () => {
    for (let i = 0; i < reached.length; i += 5) {
      await Promise.all(
        reached
          .slice(i, i + 5)
          .map((student) =>
            notifyStudentGuardians(
              profile.establishmentId,
              student.id,
              "results_published",
              (locale) => content(student, locale),
              { inBell: true }
            )
          )
      );
    }
  });

  revalidatePath("/", "layout");
  return {
    success: true as const,
    sent: reached.length,
    withoutParent: students.length - reached.length,
  };
}
