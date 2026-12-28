import { getSessionProfile } from "@/lib/auth/session";
import { keptFile } from "@/lib/etag";
import { fileHeaders } from "@/lib/file-headers";
import { prisma } from "@/lib/prisma";

/** A file, for the people of its conversation only. `?download` saves it. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const profile = await getSessionProfile();
  if (!profile) return new Response(null, { status: 401 });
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

  // A file never changes under the same id.
  const { headers, unchanged } = keptFile(request, id);
  if (unchanged) return unchanged;
  return new Response(file.data, {
    headers: {
      ...fileHeaders(file, new URL(request.url).searchParams.has("download")),
      ...headers,
    },
  });
}
