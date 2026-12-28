import { getSessionProfile } from "@/lib/auth/session";
import { examPageScope } from "@/lib/briefcase/exam-service";
import { readFile } from "@/lib/briefcase/storage";
import { prisma } from "@/lib/prisma";

/** One page of an exam, by its file: another content has another address. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const profile = await getSessionProfile();
  if (!profile) return new Response(null, { status: 401 });
  const scope = await examPageScope(profile);
  if (!scope) return new Response(null, { status: 403 });
  const { id } = await params;
  const page = await prisma.examPage.findFirst({
    where: { AND: [{ fileId: id }, scope] },
    select: { fileId: true },
  });
  const file = page && (await readFile(page.fileId));
  if (!file) return new Response(null, { status: 404 });
  return new Response(file.data, {
    headers: {
      "Content-Type": file.mime,
      "Content-Disposition": "inline",
      "Cache-Control": "private, max-age=86400",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
