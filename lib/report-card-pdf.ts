import "server-only";
import { createElement, type ReactElement } from "react";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import {
  ReportCardDocument,
  type ReportCardDocumentProps,
} from "@/app/[locale]/(dashboard)/students/[id]/report-card/report-card-document";
import { getStaffMarks, type SchoolMarks } from "@/lib/signatures";
import { reportCardUrl } from "@/lib/document-token";
import type { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { computeReportCards } from "@/lib/report-card";
import {
  CONDUCT_FIELDS,
  COUNCIL_FIELDS,
  yearDecisionText,
} from "@/lib/report-card-fields";

export const reportCardEnrollment = {
  student: true,
  class: { include: { section: true, mainTeacher: true, establishment: true } },
  schoolYear: true,
} satisfies Prisma.EnrollmentInclude;

type ReportCardEnrollment = Prisma.EnrollmentGetPayload<{
  include: typeof reportCardEnrollment;
}>;

/** DD/MM/YYYY, as on official documents. */
const printDate = (date: Date) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Douala" }).format(date);

/**
 * Report cards of one or more students of the SAME class, one page each, in
 * the given order. Access must be checked by the caller. Null when the term
 * does not belong to the class. `stamps` are for those who may use them only.
 */
export async function renderReportCards(
  enrollments: ReportCardEnrollment[],
  termId: string,
  title: string,
  stamps: SchoolMarks
): Promise<Uint8Array<ArrayBuffer> | null> {
  if (enrollments.length === 0) return null;
  const { class: cls, schoolYear } = enrollments[0];
  const ids = enrollments.map((e) => e.studentId);
  const inClass = { studentId: { in: ids }, classId: cls.id };

  const [data, remarks, absences, sanctions, sameLevelBefore] =
    await Promise.all([
      computeReportCards(ids, cls, termId),
      prisma.reportCardRemark.findMany({
        where: { studentId: { in: ids }, termId },
      }),
      prisma.absence.findMany({
        where: inClass,
        select: { studentId: true, justified: true },
      }),
      prisma.sanction.findMany({
        where: {
          studentId: { in: ids },
          date: { gte: schoolYear.startDate, lte: schoolYear.endDate },
        },
        select: { studentId: true, type: true },
      }),
      prisma.enrollment.findMany({
        where: {
          studentId: { in: ids },
          class: { level: cls.level },
          schoolYear: { startDate: { lt: schoolYear.startDate } },
        },
        select: { studentId: true },
      }),
    ]);
  if (!data) return null;

  const { mainTeacher, establishment } = cls;
  const marks = await getStaffMarks(
    [...data.values()].flatMap((d) =>
      d.groups.flatMap((g) => g.rows.flatMap((r) => r.teacherIds))
    )
  );
  const signatures = new Map(
    [...marks].flatMap(([id, { signature }]) =>
      signature ? [[id, signature] as const] : []
    )
  );
  const issuedAt = printDate(new Date());

  const cards = enrollments.map(({ id, student, status }): ReportCardDocumentProps => {
    const remark = remarks.find((r) => r.studentId === student.id);
    const own = absences.filter((a) => a.studentId === student.id);
    const countSanctions = (pattern: RegExp) =>
      sanctions.filter((s) => s.studentId === student.id && pattern.test(s.type))
        .length;
    const conduct = CONDUCT_FIELDS.map((field) => {
      const value = remark?.[field] ?? null;
      return value === null ? null : Number(value);
    });
    const lang = cls.section.code === "EN" ? "en" : "fr";
    return {
      lang,
      studentName: `${student.lastName} ${student.firstName}`,
      matricule: student.matricule,
      gender: student.gender,
      dob: student.dob ? printDate(student.dob) : "",
      pob: student.pob,
      className: cls.name,
      repeater:
        status === "repeating" ||
        sameLevelBefore.some((e) => e.studentId === student.id),
      schoolYearLabel: schoolYear.label,
      data: data.get(student.id)!,
      mainTeacher: mainTeacher
        ? `${mainTeacher.lastName} ${mainTeacher.firstName}`
        : "",
      council: COUNCIL_FIELDS.map((field) => remark?.[field] ?? null),
      conduct: conduct.some((value) => value !== null) ? conduct : null,
      absencesTotal: own.length,
      absencesUnjustified: own.filter((a) => !a.justified).length,
      detentions: countSanctions(/consigne|retenue|detention/i),
      exclusions: countSanctions(/exclu|renvoi|suspen/i),
      remark: remark?.remark ?? null,
      decision: yearDecisionText(
        remark?.decision ?? null,
        lang,
        student.gender
      ),
      issuedAt,
      checkUrl: reportCardUrl(id, termId),
      bulletinHeader: establishment.bulletinHeader,
      bulletinFooter: establishment.bulletinFooter,
    };
  });

  const buffer = await renderToBuffer(
    createElement(ReportCardDocument, {
      title,
      cards,
      signatures,
      stamps,
    }) as unknown as ReactElement<DocumentProps>
  );
  return new Uint8Array(buffer);
}
