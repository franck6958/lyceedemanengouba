import { NextResponse, type NextRequest } from "next/server";
import { INTERNAL_ROLES, requireRole } from "@/lib/auth/session";
import { canPrintClassReportCards } from "@/lib/class-report-cards";
import { safeFilename } from "@/lib/exports";
import {
  honourSelect,
  renderHonourCertificates,
} from "@/lib/honour-certificates";
import { prisma } from "@/lib/prisma";

export const maxDuration = 60;

/** Every individual roll of honour of a class for one term, to print. */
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
  const rows = await prisma.honourCertificate.findMany({
    where: {
      classId: id,
      termId: request.nextUrl.searchParams.get("term") ?? "",
      revokedAt: null,
    },
    select: honourSelect,
    orderBy: [{ student: { lastName: "asc" } }, { student: { firstName: "asc" } }],
  });
  if (rows.length === 0) {
    return NextResponse.json({ error: "no_students" }, { status: 404 });
  }
  const pdf = await renderHonourCertificates(rows);
  const name = safeFilename(
    `tableaux-honneur-${klass.name}-${rows[0].term.name}`
  );
  // Streamed: the host refuses whole answers above 4.5 MB.
  return new NextResponse(new Blob([pdf]).stream(), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${name}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
