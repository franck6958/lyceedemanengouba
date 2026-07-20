import { createElement, type ReactElement } from "react";
import { NextResponse, type NextRequest } from "next/server";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { prisma } from "@/lib/prisma";
import { requireSession, INTERNAL_ROLES } from "@/lib/auth/session";
import { canPortalViewStudent } from "@/lib/portal";
import {
  computeStudentTermReport,
  computeStudentYearReport,
  mentionForAverage,
} from "@/lib/grades";
import { ReportCardDocument } from "./report-card-document";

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

  const enrollment = await prisma.enrollment.findFirst({
    where: { studentId: id },
    orderBy: { enrolledAt: "desc" },
    include: { class: { include: { section: true } }, schoolYear: true },
  });
  if (!enrollment) {
    return NextResponse.json({ error: "no_enrollment" }, { status: 404 });
  }

  const [term, remark, establishment, report, yearReport, absenceTotal, absenceJustified] =
    await Promise.all([
      prisma.term.findUnique({ where: { id: termId } }),
      prisma.reportCardRemark.findUnique({
        where: { studentId_termId: { studentId: id, termId } },
      }),
      prisma.establishment.findUnique({
        where: { id: profile.establishmentId },
      }),
      computeStudentTermReport(id, enrollment.classId, termId),
      computeStudentYearReport(id, enrollment.classId),
      prisma.absence.count({
        where: { studentId: id, classId: enrollment.classId },
      }),
      prisma.absence.count({
        where: { studentId: id, classId: enrollment.classId, justified: true },
      }),
    ]);

  if (!term || !establishment) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const lang = enrollment.class.section.code === "EN" ? "en" : "fr";

  const buffer = await renderToBuffer(
    createElement(ReportCardDocument, {
      lang,
      establishmentName: establishment.name,
      studentName: `${student.lastName} ${student.firstName}`,
      matricule: student.matricule,
      className: enrollment.class.name,
      termName: term.name,
      schoolYearLabel: enrollment.schoolYear.label,
      subjects: report.subjects,
      average: report.average,
      mention: mentionForAverage(report.average),
      rank: report.rank,
      classSize: report.classSize,
      annualAverage: yearReport.average,
      annualRank: yearReport.rank,
      annualClassSize: yearReport.classSize,
      absencesTotal: absenceTotal,
      absencesJustified: absenceJustified,
      remark: remark?.remark ?? null,
      decision: remark?.decision ?? null,
      bulletinHeader: establishment.bulletinHeader ?? null,
      bulletinFooter: establishment.bulletinFooter ?? null,
    }) as unknown as ReactElement<DocumentProps>
  );

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="bulletin-${student.matricule}.pdf"`,
    },
  });
}
