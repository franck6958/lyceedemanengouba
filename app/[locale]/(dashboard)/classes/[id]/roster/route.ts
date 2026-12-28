import { createElement, type ReactElement } from "react";
import { NextResponse, type NextRequest } from "next/server";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { IN_CLASS } from "@/lib/next-year";
import { prisma } from "@/lib/prisma";
import { visibleClasses } from "@/lib/student-access";
import { requireRole, INTERNAL_ROLES } from "@/lib/auth/session";
import { buildXlsx, XLSX_CONTENT_TYPE, safeFilename } from "@/lib/exports";
import { RosterDocument } from "./roster-document";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const profile = await requireRole(...INTERNAL_ROLES);

  const klass = await prisma.class.findFirst({
    where: { ...visibleClasses(profile), id },
    include: { section: true, schoolYear: true, establishment: true },
  });
  if (!klass) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const enrollments = await prisma.enrollment.findMany({
    where: { classId: id, ...IN_CLASS },
    include: { student: true },
    orderBy: [{ student: { lastName: "asc" } }, { student: { firstName: "asc" } }],
  });
  const students = enrollments.map((e) => ({
    matricule: e.student.matricule,
    lastName: e.student.lastName,
    firstName: e.student.firstName,
    gender: e.student.gender ?? "",
  }));

  const format = request.nextUrl.searchParams.get("format") ?? "pdf";
  const baseName = safeFilename(`liste-${klass.name}`);

  if (format === "xlsx") {
    const data = await buildXlsx(
      klass.name,
      [
        { header: "N°", key: "n", width: 6 },
        { header: "Matricule", key: "matricule", width: 18 },
        { header: "Nom", key: "lastName", width: 22 },
        { header: "Prénom", key: "firstName", width: 22 },
        { header: "Sexe", key: "gender", width: 8 },
      ],
      students.map((s, i) => ({ n: i + 1, ...s }))
    );
    return new NextResponse(data, {
      headers: {
        "Content-Type": XLSX_CONTENT_TYPE,
        "Content-Disposition": `attachment; filename="${baseName}.xlsx"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  const lang = klass.section.code === "EN" ? "en" : "fr";
  const buffer = await renderToBuffer(
    createElement(RosterDocument, {
      lang,
      establishmentName: klass.establishment.name,
      className: klass.name,
      schoolYearLabel: klass.schoolYear.label,
      students,
    }) as unknown as ReactElement<DocumentProps>
  );

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${baseName}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
