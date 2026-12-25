"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { logAudit } from "@/lib/audit";
import { COUNCIL_ROLES, requireActionProfile } from "@/lib/auth/session";
import { getPrintableTerms } from "@/lib/class-report-cards";
import {
  deliverHonourCertificates,
  syncHonourCertificates,
} from "@/lib/honour-certificates";
import { prisma } from "@/lib/prisma";

/** The grades of a class are final for a term: the rolls of honour are made
 *  out and go to the parents. */
export async function validateGrades(classId: string, termId: string) {
  const profile = await requireActionProfile(...COUNCIL_ROLES);
  const klass = await prisma.class.findFirst({
    where: { id: String(classId), establishmentId: profile.establishmentId },
  });
  const term =
    klass && (await getPrintableTerms(klass)).find((t) => t.id === termId);
  if (!klass || !term) return { error: "not_found" as const };

  // Parents must not receive an official document that nobody signed.
  const stamps = await prisma.schoolStamp.count({
    where: { establishmentId: profile.establishmentId },
  });
  if (stamps < 2) return { error: "no_stamps" as const };

  const { count } = await prisma.gradeValidation.createMany({
    data: { classId: klass.id, termId: term.id, validatedById: profile.id },
    skipDuplicates: true,
  });
  if (count === 0) return { error: "already" as const };

  const events = await syncHonourCertificates(klass.id, term.id);
  await logAudit(profile, "validate", "grades", klass.id, {
    term_id: term.id,
    honours: events.length,
  });
  after(() => deliverHonourCertificates(events));
  revalidatePath("/", "layout");
  return { success: true as const, count: events.length };
}

/** Sends the documents that have not reached the parents: the sending was cut
 *  short, or the student had no parent on record at the time. */
export async function sendPendingHonours(classId: string, termId: string) {
  const profile = await requireActionProfile(...COUNCIL_ROLES);
  const pending = await prisma.honourCertificate.findMany({
    where: {
      classId: String(classId),
      termId: String(termId),
      class: { establishmentId: profile.establishmentId },
      revokedAt: null,
      sentAt: null,
      student: { guardians: { some: {} } },
    },
    select: { id: true },
  });
  // Waited for, unlike the first sending: the list then shows the result.
  await deliverHonourCertificates(
    pending.map(({ id }) => ({ id, change: "issued" }))
  );
  await logAudit(profile, "send", "honour_certificates", String(classId), {
    term_id: String(termId),
    honours: pending.length,
  });
  revalidatePath("/", "layout");
  return { success: true as const, count: pending.length };
}
