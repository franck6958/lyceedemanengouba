import "server-only";
import { createElement, type ReactElement } from "react";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { HonourCertificateDocument } from "@/app/[locale]/(dashboard)/students/[id]/honour-certificate/honour-certificate-document";
import type { Prisma } from "@/lib/generated/prisma/client";
import { computeTermReports } from "@/lib/grades";
import type { HonourCertificate } from "@/lib/honour-certificate";
import {
  honourChange,
  printedAverage,
  type HonourChange,
} from "@/lib/honour-rules";
import { IN_CLASS } from "@/lib/next-year";
import { honourTemplate, notifyGuardiansOfStudents } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { classSeries } from "@/lib/school-card";
import { getOtherStamps, getStamps } from "@/lib/school-stamps";

export const honourSelect = {
  id: true,
  studentId: true,
  termId: true,
  average: true,
  issuedAt: true,
  student: { select: { firstName: true, lastName: true } },
  class: {
    select: {
      name: true,
      establishmentId: true,
      schoolYear: { select: { label: true } },
    },
  },
  term: { select: { name: true } },
} satisfies Prisma.HonourCertificateSelect;

type HonourRow = Prisma.HonourCertificateGetPayload<{
  select: typeof honourSelect;
}>;

export const toCertificate = (row: HonourRow): HonourCertificate => ({
  lastName: row.student.lastName,
  firstName: row.student.firstName,
  className: row.class.name,
  series: classSeries(row.class.name),
  average: Number(row.average),
  termName: row.term.name,
  year: row.class.schoolYear.label,
  issuedOn: row.issuedAt,
});

/** One page per student, all of the same school. Access must be checked by
 *  the caller. */
export async function renderHonourCertificates(rows: HonourRow[]) {
  const { establishmentId } = rows[0].class;
  const [stamps, others] = await Promise.all([
    getStamps(establishmentId),
    getOtherStamps(establishmentId, "onHonourRolls"),
  ]);
  const buffer = await renderToBuffer(
    createElement(HonourCertificateDocument, {
      title: "Tableau d'honneur",
      certificates: rows.map(toCertificate),
      ...stamps,
      others,
    }) as unknown as ReactElement<DocumentProps>
  );
  return new Uint8Array(buffer);
}

export type HonourEvent = { id: string; change: HonourChange };

/**
 * Brings the rolls of honour of a class in line with its grades. Nothing
 * before the grades of the term are validated. Each change is written only if
 * nobody else has made it meanwhile, so that parents are told once.
 */
export async function syncHonourCertificates(
  classId: string,
  termId: string
): Promise<HonourEvent[]> {
  const validated = await prisma.gradeValidation.findUnique({
    where: { classId_termId: { classId, termId } },
    select: { classId: true },
  });
  if (!validated) return [];

  const enrollments = await prisma.enrollment.findMany({
    where: { classId, ...IN_CLASS },
    select: { studentId: true },
  });
  const ids = enrollments.map((e) => e.studentId);
  const [reports, existing] = await Promise.all([
    computeTermReports(ids, classId, termId),
    prisma.honourCertificate.findMany({
      where: { termId, studentId: { in: ids } },
    }),
  ]);
  const current = new Map(existing.map((c) => [c.studentId, c]));

  const events: HonourEvent[] = [];
  for (const studentId of ids) {
    const held = current.get(studentId) ?? null;
    const average = reports.get(studentId)?.average ?? null;
    const change = honourChange(
      held && {
        average: Number(held.average),
        revoked: held.revokedAt !== null,
      },
      average
    );
    if (!change) continue;

    if (!held) {
      const [created] = await prisma.honourCertificate.createManyAndReturn({
        data: { studentId, classId, termId, average: printedAverage(average!) },
        skipDuplicates: true,
        select: { id: true },
      });
      if (created) events.push({ id: created.id, change });
      continue;
    }
    const { count } = await prisma.honourCertificate.updateMany({
      where: {
        id: held.id,
        average: held.average,
        revokedAt: held.revokedAt,
      },
      data:
        change === "withdrawn"
          ? { revokedAt: new Date() }
          : {
              classId,
              average: printedAverage(average!),
              issuedAt: new Date(),
              revokedAt: null,
              sentAt: null,
            },
    });
    if (count === 0) continue;
    // Parents who never heard of it have nothing to be corrected about.
    if (held.sentAt) events.push({ id: held.id, change });
    else if (change !== "withdrawn") events.push({ id: held.id, change: "issued" });
  }
  return events;
}

/** Tells the parents, a few students at a time, with the document attached to
 *  the e-mail. Slow: call it once the user has the answer. */
export async function deliverHonourCertificates(events: HonourEvent[]) {
  const rows = new Map(
    (
      await prisma.honourCertificate.findMany({
        where: { id: { in: events.map((e) => e.id) } },
        select: {
          ...honourSelect,
          student: {
            select: {
              firstName: true,
              lastName: true,
              _count: { select: { guardians: true } },
            },
          },
        },
      })
    ).map((row) => [row.id, row])
  );
  const deliver = async ({ id, change }: HonourEvent) => {
    const row = rows.get(id);
    if (!row || row.student._count.guardians === 0) return;
    await notifyGuardiansOfStudents(
      row.class.establishmentId,
      [row.studentId],
      "honour_roll",
      (locale) =>
        honourTemplate(locale, change, {
          studentName: `${row.student.lastName} ${row.student.firstName}`,
          termName: row.term.name,
          average: Number(row.average),
        }),
      row.studentId,
      {
        url: `/me/honour-roll?child=${row.studentId}`,
        attachment:
          change === "withdrawn"
            ? undefined
            : async () => ({
                filename: "tableau-honneur.pdf",
                content: Buffer.from(await renderHonourCertificates([row])),
              }),
      }
    );
    // Not when it changed again meanwhile: that change sends its own message.
    await prisma.honourCertificate.updateMany({
      where: { id, issuedAt: row.issuedAt },
      data: { sentAt: new Date() },
    });
  };
  for (let i = 0; i < events.length; i += 5) {
    const results = await Promise.allSettled(events.slice(i, i + 5).map(deliver));
    for (const result of results) {
      if (result.status === "rejected") {
        console.error("honour_delivery_failed", result.reason);
      }
    }
  }
}

/** After grades or coefficients changed: every validated term they touch.
 *  Never throws, since the change itself is already saved. */
export async function refreshHonourCertificates(
  classId: string,
  sequenceId?: string
) {
  try {
    const terms = await prisma.gradeValidation.findMany({
      where: {
        classId,
        ...(sequenceId && { term: { sequences: { some: { id: sequenceId } } } }),
      },
      select: { termId: true },
    });
    for (const { termId } of terms) {
      await deliverHonourCertificates(
        await syncHonourCertificates(classId, termId)
      );
    }
  } catch (error) {
    console.error("honour_refresh_failed", error);
  }
}

/** The documents a student holds today, latest first. */
export const getStudentHonours = (studentId: string) =>
  prisma.honourCertificate.findMany({
    where: { studentId, revokedAt: null },
    select: honourSelect,
    orderBy: [
      { class: { schoolYear: { startDate: "desc" } } },
      { term: { order: "desc" } },
    ],
  });
