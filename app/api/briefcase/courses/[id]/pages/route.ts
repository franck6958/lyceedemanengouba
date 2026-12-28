import { z } from "zod";
import { getSessionProfile } from "@/lib/auth/session";
import { MAX_PAGE_BYTES, MAX_PAGES } from "@/lib/briefcase/rules";
import { addPage, ownsBriefcase } from "@/lib/briefcase/service";

const side = z.coerce.number().int().min(1).max(10_000);
const query = z.object({
  position: z.coerce.number().int().min(1).max(MAX_PAGES),
  width: side,
  height: side,
});

/** Receives one page of a course, as the body of the request. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const profile = await getSessionProfile();
  if (!profile) return Response.json({ error: "failed" }, { status: 401 });
  if (!ownsBriefcase(profile)) {
    return Response.json({ error: "failed" }, { status: 403 });
  }
  const page = query.safeParse(
    Object.fromEntries(new URL(request.url).searchParams)
  );
  if (!page.success) return Response.json({ error: "failed" }, { status: 400 });
  if (Number(request.headers.get("content-length")) > MAX_PAGE_BYTES) {
    return Response.json({ error: "file_size" }, { status: 413 });
  }
  const { id } = await params;
  const result = await addPage(
    profile,
    id,
    page.data,
    new Uint8Array(await request.arrayBuffer())
  );
  return Response.json(result, { status: "ok" in result ? 200 : 422 });
}
