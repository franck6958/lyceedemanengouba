import { getSessionProfile } from "@/lib/auth/session";
import { readerScope } from "@/lib/briefcase/queries";
import { readFile } from "@/lib/briefcase/storage";
import { prisma } from "@/lib/prisma";

/** One page of a course, for whoever may read it. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const profile = await getSessionProfile();
  if (!profile) return new Response(null, { status: 401 });
  const scope = await readerScope(profile);
  if (!scope) return new Response(null, { status: 404 });
  const { id } = await params;
  const page = await prisma.coursePage.findFirst({
    where: { id, course: scope },
    select: { fileId: true },
  });
  const file = page && (await readFile(page.fileId));
  if (!file) return new Response(null, { status: 404 });
  return new Response(file.data, {
    headers: {
      "Content-Type": file.mime,
      "Content-Disposition": "inline",
      // A day: turning back pages costs nothing, and a course that is no
      // longer shared does not stay for ever.
      "Cache-Control": "private, max-age=86400",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
