import {
  attachmentType,
  isImageType,
  matchesType,
  MAX_ATTACHMENT_BYTES,
  MAX_DAILY_BYTES,
  type AttachmentError,
} from "@/lib/attachments";
import { getSessionProfile, outsideSchool } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

const DAY_MS = 86_400_000;

const refuse = (error: AttachmentError, status: number) =>
  Response.json({ error }, { status });

const pixels = (value: string | null) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= 20_000 ? n : null;
};

/** Receives one file for a conversation, as the body of the request. It only
 *  shows there once a message is sent with it. */
export async function POST(request: Request) {
  const profile = await getSessionProfile();
  if (!profile) return refuse("file_failed", 401);
  if (outsideSchool(profile)) return refuse("file_failed", 403);

  const params = new URL(request.url).searchParams;
  const threadId = params.get("thread") ?? "";
  const name = (params.get("name") ?? "")
    .replace(/[\p{Cc}\p{Cf}/\\]/gu, "")
    .trim()
    .slice(-150);
  const mime = attachmentType(name);
  if (!mime) return refuse("file_type", 415);
  if (Number(request.headers.get("content-length")) > MAX_ATTACHMENT_BYTES) {
    return refuse("file_size", 413);
  }

  const now = Date.now();
  const [participant, today] = await Promise.all([
    prisma.threadParticipant.findUnique({
      where: { threadId_userId: { threadId, userId: profile.id } },
      select: { userId: true },
    }),
    prisma.messageAttachment.aggregate({
      where: {
        uploaderId: profile.id,
        createdAt: { gt: new Date(now - DAY_MS) },
      },
      _sum: { size: true },
    }),
  ]);
  if (!participant) return refuse("file_failed", 403);

  const data = new Uint8Array(await request.arrayBuffer());
  if (data.length > MAX_ATTACHMENT_BYTES) return refuse("file_size", 413);
  if (data.length === 0 || !matchesType(data, mime)) {
    return refuse("file_type", 415);
  }
  if ((today._sum.size ?? 0) + data.length > MAX_DAILY_BYTES) {
    return refuse("file_quota", 429);
  }

  const image = isImageType(mime);
  const [{ id }] = await prisma.$transaction([
    prisma.messageAttachment.create({
      data: {
        threadId,
        uploaderId: profile.id,
        name,
        mime,
        size: data.length,
        width: image ? pixels(params.get("width")) : null,
        height: image ? pixels(params.get("height")) : null,
        data,
      },
      select: { id: true },
    }),
    // Files of messages that were given up.
    prisma.messageAttachment.deleteMany({
      where: {
        uploaderId: profile.id,
        messageId: null,
        createdAt: { lt: new Date(now - DAY_MS) },
      },
    }),
  ]);
  return Response.json({ id });
}
