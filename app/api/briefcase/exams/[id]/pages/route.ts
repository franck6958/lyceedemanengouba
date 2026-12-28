import { z } from "zod";
import { getSessionProfile } from "@/lib/auth/session";
import { addExamPage } from "@/lib/briefcase/exam-service";
import { MAX_PAGE_BYTES } from "@/lib/briefcase/rules";
import { ownsBriefcase } from "@/lib/briefcase/service";
import { examPartSchema } from "@/lib/validation/briefcase";

const side = z.coerce.number().int().min(1).max(10_000);
const query = z.object({
  page: z.uuid(),
  part: examPartSchema,
  width: side,
  height: side,
});

/** Receives one page of an exam, as the body of the request. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const profile = await getSessionProfile();
  if (!profile) return Response.json({ error: "failed" }, { status: 401 });
  if (!ownsBriefcase(profile)) {
    return Response.json({ error: "failed" }, { status: 403 });
  }
  const parsed = query.safeParse(
    Object.fromEntries(new URL(request.url).searchParams)
  );
  if (!parsed.success) return Response.json({ error: "failed" }, { status: 400 });
  if (Number(request.headers.get("content-length")) > MAX_PAGE_BYTES) {
    return Response.json({ error: "file_size" }, { status: 413 });
  }
  const { page: id, ...page } = parsed.data;
  const result = await addExamPage(
    profile,
    (await params).id,
    { id, ...page },
    new Uint8Array(await request.arrayBuffer())
  );
  return Response.json(result, { status: "ok" in result ? 200 : 422 });
}
