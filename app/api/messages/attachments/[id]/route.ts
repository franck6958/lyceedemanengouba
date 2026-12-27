import { isImageType } from "@/lib/attachments";
import { getSessionProfile, outsideSchool } from "@/lib/auth/session";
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

  const image = isImageType(file.mime);
  const inline =
    (image || file.mime === "application/pdf") &&
    !new URL(request.url).searchParams.has("download");
  // Readable by every browser first, then the exact name.
  const plain = file.name.replace(/[^\x20-\x7e]|["%\\]/g, "_");
  const exact = encodeURIComponent(file.name).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return new Response(file.data, {
    headers: {
      "Content-Type": file.mime,
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${plain}"; filename*=UTF-8''${exact}`,
      "Cache-Control": "private, max-age=31536000, immutable",
      ...(file.mime === "application/pdf"
        ? {}
        : { "Content-Security-Policy": "default-src 'none'; sandbox" }),
    },
  });
}
