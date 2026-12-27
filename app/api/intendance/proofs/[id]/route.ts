import { FINANCE_ROLES, getSessionProfile } from "@/lib/auth/session";
import { fileHeaders } from "@/lib/file-headers";
import { prisma } from "@/lib/prisma";

/** The proof of an expense, for the bursar and the administration only. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const profile = await getSessionProfile();
  if (!profile) return new Response(null, { status: 401 });
  if (!FINANCE_ROLES.includes(profile.role)) {
    return new Response(null, { status: 403 });
  }
  const { id } = await params;
  const proof = await prisma.expenseProof.findFirst({
    where: { id, establishmentId: profile.establishmentId },
    select: { name: true, mime: true, data: true },
  });
  if (!proof) return new Response(null, { status: 404 });
  return new Response(proof.data, {
    headers: {
      ...fileHeaders(proof, new URL(request.url).searchParams.has("download")),
      // A shared computer must not keep it once the account is signed out.
      "Cache-Control": "private, no-store",
    },
  });
}
