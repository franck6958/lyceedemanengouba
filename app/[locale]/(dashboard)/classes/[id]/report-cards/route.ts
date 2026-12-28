import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole, INTERNAL_ROLES } from "@/lib/auth/session";
import { canPrintClassReportCards } from "@/lib/class-report-cards";
import { safeFilename } from "@/lib/exports";
import { takeSchoolStamps } from "@/lib/signatures";
import { reportCardEnrollment, renderReportCards } from "@/lib/report-card-pdf";

// A full class is one page per student.
export const maxDuration = 60;

/** Report cards of a whole class for one term, in a single PDF. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const profile = await requireRole(...INTERNAL_ROLES);

  const klass = await prisma.class.findFirst({
    where: { id, establishmentId: profile.establishmentId },
  });
  if (!klass) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (!canPrintClassReportCards(profile, klass)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const term = await prisma.term.findFirst({
    where: {
      id: request.nextUrl.searchParams.get("termId") ?? "",
      schoolYearId: klass.schoolYearId,
      sectionId: klass.sectionId,
    },
  });
  if (!term) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const enrollments = await prisma.enrollment.findMany({
    where: { classId: id, status: { in: ["active", "repeating"] } },
    include: reportCardEnrollment,
    orderBy: [{ student: { lastName: "asc" } }, { student: { firstName: "asc" } }],
  });
  const stamps = await takeSchoolStamps(
    profile,
    klass,
    "class_report_cards",
    id,
    { class: klass.name, term: term.name }
  );
  const pdf = await renderReportCards(
    enrollments,
    term.id,
    `Bulletins - ${klass.name} - ${term.name}`,
    stamps
  );
  if (!pdf) {
    return NextResponse.json({ error: "no_students" }, { status: 404 });
  }

  return new NextResponse(pdf, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${safeFilename(`bulletins-${klass.name}-${term.name}`)}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
