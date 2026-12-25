import { NextResponse, type NextRequest } from "next/server";
import { INTERNAL_ROLES, requireSession } from "@/lib/auth/session";
import { safeFilename } from "@/lib/exports";
import {
  honourSelect,
  renderHonourCertificates,
} from "@/lib/honour-certificates";
import { canPortalViewStudent } from "@/lib/portal";
import { prisma } from "@/lib/prisma";

/** A student's roll of honour for one term. Parents only open their own
 *  children's, and a withdrawn one no longer exists. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const profile = await requireSession();
  if (
    !INTERNAL_ROLES.includes(profile.role) &&
    !(await canPortalViewStudent(profile, id))
  ) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const row = await prisma.honourCertificate.findFirst({
    where: {
      studentId: id,
      termId: request.nextUrl.searchParams.get("termId") ?? "",
      revokedAt: null,
      class: { establishmentId: profile.establishmentId },
    },
    select: honourSelect,
  });
  if (!row) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const name = safeFilename(
    `tableau-honneur-${row.student.lastName}-${row.term.name}`
  );
  return new NextResponse(new Blob([await renderHonourCertificates([row])]), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${name}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
