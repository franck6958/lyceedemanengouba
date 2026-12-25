import { createElement, type ReactElement } from "react";
import { NextResponse, type NextRequest } from "next/server";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { INTERNAL_ROLES, requireRole } from "@/lib/auth/session";
import { canPrintClassReportCards } from "@/lib/class-report-cards";
import { safeFilename } from "@/lib/exports";
import { getHonourRoll } from "@/lib/honour-roll";
import { prisma } from "@/lib/prisma";
import { TEST_PHOTO_DATA } from "@/lib/test-photos";
import { PosterDocument } from "./poster-document";

export const maxDuration = 60;

/** The roll of honour of a class for one term, ready to post. Students whose
 *  parents have not agreed are never on it. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const profile = await requireRole(...INTERNAL_ROLES);
  const klass = await prisma.class.findFirst({
    where: { id, establishmentId: profile.establishmentId },
    include: { section: true, schoolYear: true, establishment: true },
  });
  if (!klass) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (!canPrintClassReportCards(profile, klass)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const term = await prisma.term.findFirst({
    where: {
      id: request.nextUrl.searchParams.get("term") ?? "",
      schoolYearId: klass.schoolYearId,
      sectionId: klass.sectionId,
    },
  });
  if (!term) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const students = (await getHonourRoll(id, term.id)).filter(
    (s) => s.posterConsent
  );
  if (students.length === 0) {
    return NextResponse.json({ error: "no_students" }, { status: 404 });
  }
  const photos = new Map(
    (
      await prisma.studentPhoto.findMany({
        where: { studentId: { in: students.map((s) => s.id) } },
        select: { studentId: true, data: true },
      })
    ).map((p) => [p.studentId, Buffer.from(p.data)])
  );

  const pdf = await renderToBuffer(
    createElement(PosterDocument, {
      lang: klass.section.code === "EN" ? "en" : "fr",
      school: klass.establishment.name,
      className: klass.name,
      termName: term.name,
      year: klass.schoolYear.label,
      students: students.map((s) => ({
        id: s.id,
        lastName: s.lastName,
        firstName: s.firstName,
        distinction: s.distinction,
        photo:
          photos.get(s.id) ??
          (s.testPhoto
            ? Buffer.from(TEST_PHOTO_DATA[s.gender as "F" | "M"], "base64")
            : null),
      })),
    }) as unknown as ReactElement<DocumentProps>
  );

  // Streamed: the host refuses whole answers above 4.5 MB.
  return new NextResponse(new Blob([new Uint8Array(pdf)]).stream(), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${safeFilename(`tableau-honneur-${klass.name}-${term.name}`)}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
