import { getSessionProfile, outsideSchool } from "@/lib/auth/session";
import { fileHeaders } from "@/lib/file-headers";
import { prisma } from "@/lib/prisma";

/** A file, for the people of its conversation only. `?download` saves it. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const profile = await getSessionProfile();
  if (!profile) return new Response(null, { status: 401 });
  if (outsideSchool(profile)) return new Response(null, { status: 403 });
  const { id } = await params;
  const file = await prisma.messageAttachment.findFirst({
    where: {
      id,
      messageId: { not: null },
      thread: { participants: { some: { userId: profile.id } } },
    },
    select: { name: true, mime: true, data: true },
  });
  if (!file) return new Response(null, { status: 404 });

  return new Response(file.data, {
    headers: {
      ...fileHeaders(file, new URL(request.url).searchParams.has("download")),
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
