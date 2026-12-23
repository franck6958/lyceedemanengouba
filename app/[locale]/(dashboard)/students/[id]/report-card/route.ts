import { createElement, type ReactElement } from "react";
import { NextResponse, type NextRequest } from "next/server";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { prisma } from "@/lib/prisma";
import { requireSession, INTERNAL_ROLES } from "@/lib/auth/session";
import { canPortalViewStudent } from "@/lib/portal";
import { computeReportCard } from "@/lib/report-card";
import { CONDUCT_FIELDS, COUNCIL_FIELDS } from "@/lib/report-card-fields";
import { ReportCardDocument } from "./report-card-document";

/** DD/MM/YYYY, as on official documents. */
const printDate = (date: Date) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Douala" }).format(date);

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const profile = await requireSession();

  // Internal staff may open any student's report card; a portal user (élève /
  // parent) may only open their own / their child's.
  if (
    !INTERNAL_ROLES.includes(profile.role) &&
    !(await canPortalViewStudent(profile, id))
  ) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const termId = request.nextUrl.searchParams.get("termId");
  if (!termId) {
    return NextResponse.json(
      { error: "termId query param required" },
      { status: 400 }
    );
  }

  const student = await prisma.student.findFirst({
    where: { id, establishmentId: profile.establishmentId },
  });
  if (!student) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const term = await prisma.term.findFirst({
    where: {
      id: termId,
      schoolYear: { establishmentId: profile.establishmentId },
    },
  });
  if (!term) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  // The enrollment of the term's own year, so past report cards keep the
  // class the student was in at the time.
  const enrollment = await prisma.enrollment.findUnique({
    where: {
      studentId_schoolYearId: { studentId: id, schoolYearId: term.schoolYearId },
    },
    include: {
      class: { include: { section: true, mainTeacher: true } },
      schoolYear: true,
    },
  });
  if (!enrollment) {
    return NextResponse.json({ error: "no_enrollment" }, { status: 404 });
  }

  const absenceScope = { studentId: id, classId: enrollment.classId };
  const [
    data,
    remark,
    establishment,
    absencesTotal,
    absencesUnjustified,
    sanctions,
    sameLevelBefore,
  ] = await Promise.all([
    computeReportCard(id, enrollment.class, termId),
    prisma.reportCardRemark.findUnique({
      where: { studentId_termId: { studentId: id, termId } },
    }),
    prisma.establishment.findUnique({
      where: { id: profile.establishmentId },
    }),
    prisma.absence.count({ where: absenceScope }),
    prisma.absence.count({ where: { ...absenceScope, justified: false } }),
    prisma.sanction.findMany({
      where: {
        studentId: id,
        date: {
          gte: enrollment.schoolYear.startDate,
          lte: enrollment.schoolYear.endDate,
        },
      },
      select: { type: true },
    }),
    prisma.enrollment.count({
      where: {
        studentId: id,
        class: { level: enrollment.class.level },
        schoolYear: { startDate: { lt: enrollment.schoolYear.startDate } },
      },
    }),
  ]);

  if (!data || !establishment) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const lang = enrollment.class.section.code === "EN" ? "en" : "fr";
  const countSanctions = (pattern: RegExp) =>
    sanctions.filter((s) => pattern.test(s.type)).length;

  const mainTeacher = enrollment.class.mainTeacher;
  const conduct = CONDUCT_FIELDS.map((field) => {
    const value = remark?.[field] ?? null;
    return value === null ? null : Number(value);
  });

  const buffer = await renderToBuffer(
    createElement(ReportCardDocument, {
      lang,
      studentName: `${student.lastName} ${student.firstName}`,
      matricule: student.matricule,
      gender: student.gender,
      dob: student.dob ? printDate(student.dob) : "",
      pob: student.pob,
      className: enrollment.class.name,
      repeater: enrollment.status === "repeating" || sameLevelBefore > 0,
      schoolYearLabel: enrollment.schoolYear.label,
      data,
      mainTeacher: mainTeacher
        ? `${mainTeacher.lastName} ${mainTeacher.firstName}`
        : "",
      council: COUNCIL_FIELDS.map((field) => remark?.[field] ?? null),
      conduct: conduct.some((value) => value !== null) ? conduct : null,
      absencesTotal,
      absencesUnjustified,
      detentions: countSanctions(/consigne|retenue|detention/i),
      exclusions: countSanctions(/exclu|renvoi|suspen/i),
      remark: remark?.remark ?? null,
      decision: remark?.decision ?? null,
      issuedAt: printDate(new Date()),
      bulletinHeader: establishment.bulletinHeader,
      bulletinFooter: establishment.bulletinFooter,
    }) as unknown as ReactElement<DocumentProps>
  );

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="bulletin-${student.matricule}.pdf"`,
    },
  });
}
