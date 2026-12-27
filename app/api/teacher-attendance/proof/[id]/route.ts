import { getSessionProfile, outsideSchool } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { DECIDERS } from "@/lib/teacher-attendance/rules";

/** The proof given by a teacher. It may be medical: only they and those who
 *  answer it may open it, and each opening by the latter is recorded. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const profile = await getSessionProfile();
  if (!profile) return new Response(null, { status: 401 });
  if (outsideSchool(profile)) return new Response(null, { status: 403 });
  const excuse = await prisma.teacherExcuse.findFirst({
    where: { id, establishmentId: profile.establishmentId },
    select: { staffId: true, proof: true, proofType: true },
  });
  const own = !!profile.staffId && excuse?.staffId === profile.staffId;
  if (!excuse || (!own && !DECIDERS.includes(profile.role))) {
    return new Response(null, { status: 404 });
  }
  if (!excuse.proof || !excuse.proofType) return new Response(null, { status: 404 });
  if (!own) {
    await prisma.auditLog.create({
      data: {
        establishmentId: profile.establishmentId,
        actorUserId: profile.id,
        action: "open_proof",
        entityType: "teacher_excuse",
        entityId: id,
        metadata: { staffId: excuse.staffId },
      },
    });
  }
  const pdf = excuse.proofType === "application/pdf";
  return new Response(excuse.proof, {
    headers: {
      "Content-Type": pdf ? "application/pdf" : "image/jpeg",
      "Content-Disposition": `inline; filename="justificatif.${pdf ? "pdf" : "jpg"}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
