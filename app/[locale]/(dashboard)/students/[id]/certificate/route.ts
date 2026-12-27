import { createElement, type ReactElement } from "react";
import { NextResponse, type NextRequest } from "next/server";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { prisma } from "@/lib/prisma";
import { requireRole, REGISTRAR_ROLES } from "@/lib/auth/session";
import { certificateUrl } from "@/lib/document-token";
import { formatDate } from "@/lib/format";
import { takeSchoolStamps } from "@/lib/signatures";
import { CertificateDocument } from "./certificate-document";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const profile = await requireRole(...REGISTRAR_ROLES);

  const student = await prisma.student.findFirst({
    where: { id, establishmentId: profile.establishmentId },
    include: { establishment: true },
  });
  if (!student) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const enrollment = await prisma.enrollment.findFirst({
    where: { studentId: id },
    // The current year first: a place for next year may already be made.
    orderBy: [{ schoolYear: { isCurrent: "desc" } }, { enrolledAt: "desc" }],
    include: { class: { include: { section: true } }, schoolYear: true },
  });
  if (!enrollment) {
    return NextResponse.json({ error: "no_enrollment" }, { status: 404 });
  }

  const lang = enrollment.class.section.code === "EN" ? "en" : "fr";
  const now = new Date();
  const issuedAt = new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Douala",
  }).format(now);

  const stamps = await takeSchoolStamps(
    profile,
    enrollment.class,
    "certificate",
    id,
    { matricule: student.matricule }
  );
  const buffer = await renderToBuffer(
    createElement(CertificateDocument, {
      lang,
      establishmentName: student.establishment.name,
      establishmentAddress: student.establishment.address ?? "",
      studentName: `${student.lastName} ${student.firstName}`,
      matricule: student.matricule,
      dob: student.dob ? formatDate(student.dob) : "",
      pob: student.pob ?? "",
      className: enrollment.class.name,
      schoolYearLabel: enrollment.schoolYear.label,
      issuedAt,
      checkUrl: certificateUrl(
        enrollment.id,
        new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Douala" }).format(
          now
        )
      ),
      ...stamps,
    }) as unknown as ReactElement<DocumentProps>
  );

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="certificat-${student.matricule}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
