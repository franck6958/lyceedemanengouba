import { getSessionProfile, outsideSchool } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

/** Polled by the open conversation: who has received and read what, and
 *  whether there is something new to load. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const profile = await getSessionProfile();
  if (!profile) return new Response(null, { status: 401 });
  if (outsideSchool(profile)) return new Response(null, { status: 403 });
  const { id } = await params;
  const thread = await prisma.thread.findFirst({
    where: { id, participants: { some: { userId: profile.id } } },
    select: {
      participants: {
        where: { userId: { not: profile.id } },
        select: {
          userId: true,
          lastReadAt: true,
          user: { select: { lastSeenAt: true } },
        },
      },
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { id: true },
      },
    },
  });
  if (!thread) return new Response(null, { status: 404 });
  return Response.json(
    {
      lastMessageId: thread.messages[0]?.id ?? null,
      participants: thread.participants.map((p) => ({
        id: p.userId,
        lastReadAt: p.lastReadAt,
        lastSeenAt: p.user.lastSeenAt,
      })),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
