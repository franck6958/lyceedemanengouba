import { getSessionProfile } from "@/lib/auth/session";
import { readerScope } from "@/lib/briefcase/queries";
import { MAX_FILE_BYTES } from "@/lib/briefcase/rules";
import { addFile, ownsBriefcase } from "@/lib/briefcase/service";
import { readFile } from "@/lib/briefcase/storage";
import { prisma } from "@/lib/prisma";

type Context = { params: Promise<{ id: string }> };

/** Receives the Word or PowerPoint file of a course. */
export async function POST(request: Request, { params }: Context) {
  const profile = await getSessionProfile();
  if (!profile) return Response.json({ error: "failed" }, { status: 401 });
  if (!ownsBriefcase(profile)) {
    return Response.json({ error: "failed" }, { status: 403 });
  }
  if (Number(request.headers.get("content-length")) > MAX_FILE_BYTES) {
    return Response.json({ error: "file_size" }, { status: 413 });
  }
  const { id } = await params;
  const result = await addFile(
    profile,
    id,
    new URL(request.url).searchParams.get("name") ?? "",
    new Uint8Array(await request.arrayBuffer())
  );
  return Response.json(result, { status: "ok" in result ? 200 : 422 });
}

/** The file, for whoever may read the course. */
export async function GET(_request: Request, { params }: Context) {
  const profile = await getSessionProfile();
  if (!profile) return new Response(null, { status: 401 });
  const scope = await readerScope(profile);
  if (!scope) return new Response(null, { status: 403 });
  const { id } = await params;
  const course = await prisma.course.findFirst({
    where: { id, ...scope },
    select: { fileId: true, fileName: true },
  });
  const file = course?.fileId ? await readFile(course.fileId) : null;
  if (!course || !file) return new Response(null, { status: 404 });
  const name = course.fileName ?? "cours";
  // Readable by every browser first, then the exact name.
  const plain = name.replace(/[^\x20-\x7e]|["%\\]/g, "_");
  const exact = encodeURIComponent(name).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return new Response(file.data, {
    headers: {
      "Content-Type": file.mime,
      "Content-Disposition": `attachment; filename="${plain}"; filename*=UTF-8''${exact}`,
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
