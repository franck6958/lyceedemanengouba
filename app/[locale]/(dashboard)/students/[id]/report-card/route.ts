import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession, INTERNAL_ROLES } from "@/lib/auth/session";
import { canPortalViewStudent } from "@/lib/portal";
import { takeSchoolStamps } from "@/lib/signatures";
import { visibleStudents } from "@/lib/student-access";
import { reportCardEnrollment, renderReportCards } from "@/lib/report-card-pdf";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const profile = await requireSession();

  // The administration may open any student's report card, a teacher those of
  // their classes (visibleStudents, below); a portal user (élève /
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
    where: { ...visibleStudents(profile), id },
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
    include: reportCardEnrollment,
  });
  if (!enrollment) {
    return NextResponse.json({ error: "no_enrollment" }, { status: 404 });
  }

  const stamps = await takeSchoolStamps(
    profile,
    enrollment.class,
    "report_card",
    id,
    { matricule: student.matricule, term: term.name }
  );
  const pdf = await renderReportCards(
    [enrollment],
    termId,
    `Bulletin - ${student.lastName} ${student.firstName}`,
    stamps
  );
  if (!pdf) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  return new NextResponse(pdf, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="bulletin-${student.matricule}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
