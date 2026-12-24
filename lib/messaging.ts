import "server-only";
import { prisma } from "@/lib/prisma";
import { INTERNAL_ROLES, type SessionProfile } from "@/lib/auth/session";
import type {
  DirectoryEntry,
  ThreadDetail,
  ThreadListItem,
} from "@/lib/messaging-types";
import type { UserRole } from "@/lib/generated/prisma/client";

type NamedUser = {
  email: string;
  staff: { firstName: string; lastName: string } | null;
  student: { firstName: string; lastName: string } | null;
  guardian: { firstName: string; lastName: string } | null;
};

export function userDisplayName(u: NamedUser): string {
  if (u.staff) return `${u.staff.lastName} ${u.staff.firstName}`;
  if (u.student) return `${u.student.lastName} ${u.student.firstName}`;
  if (u.guardian) return `${u.guardian.lastName} ${u.guardian.firstName}`;
  return u.email.split("@")[0] || u.email;
}

/** Just what userDisplayName needs. */
const personName = { select: { firstName: true, lastName: true } } as const;
export const nameSelect = {
  email: true,
  staff: personName,
  student: personName,
  guardian: personName,
} as const;

const nameInclude = { staff: true, student: true, guardian: true } as const;

const toEntry = (u: NamedUser & { id: string; role: UserRole }): DirectoryEntry => ({
  id: u.id,
  name: userDisplayName(u),
  role: u.role,
});

/**
 * Users the current account may start a conversation with. Portal users
 * (élève / parent) may only message internal staff; staff may message anyone
 * in the establishment. Self is always excluded.
 */
export async function getMessagingDirectory(
  profile: SessionProfile
): Promise<DirectoryEntry[]> {
  const isPortal = !INTERNAL_ROLES.includes(profile.role);
  const users = await prisma.user.findMany({
    where: {
      establishmentId: profile.establishmentId,
      id: { not: profile.id },
      ...(isPortal ? { role: { in: INTERNAL_ROLES } } : {}),
    },
    include: nameInclude,
    orderBy: { email: "asc" },
  });
  return users.map(toEntry);
}

/** Whether a portal user is allowed to open a conversation with each recipient. */
export async function assertRecipientsAllowed(
  profile: SessionProfile,
  recipientIds: string[]
): Promise<boolean> {
  const isPortal = !INTERNAL_ROLES.includes(profile.role);
  const count = await prisma.user.count({
    where: {
      id: { in: recipientIds },
      establishmentId: profile.establishmentId,
      ...(isPortal ? { role: { in: INTERNAL_ROLES } } : {}),
    },
  });
  return count === recipientIds.length;
}

/** Someone else wrote the latest message since the reader last looked. */
export function isUnread(
  profile: SessionProfile,
  latest: { authorId: string; createdAt: Date } | null,
  lastReadAt: Date | null
): boolean {
  return (
    !!latest &&
    latest.authorId !== profile.id &&
    (!lastReadAt || lastReadAt < latest.createdAt)
  );
}

export async function getUserThreads(
  profile: SessionProfile
): Promise<ThreadListItem[]> {
  const parts = await prisma.threadParticipant.findMany({
    where: { userId: profile.id },
    include: {
      thread: {
        include: {
          participants: { include: { user: { include: nameInclude } } },
          messages: { orderBy: { createdAt: "desc" }, take: 1 },
        },
      },
    },
  });

  return parts
    .map((p) => {
      const t = p.thread;
      const last = t.messages[0] ?? null;
      const unread = isUnread(profile, last, p.lastReadAt);
      return {
        id: t.id,
        subject: t.subject,
        lastMessageAt: t.lastMessageAt,
        preview: last ? last.body.slice(0, 120) : "",
        lastIsMine: last?.authorId === profile.id,
        participants: t.participants
          .filter((pp) => pp.userId !== profile.id)
          .map((pp) => toEntry(pp.user)),
        unread,
      };
    })
    .sort((a, b) => b.lastMessageAt.getTime() - a.lastMessageAt.getTime());
}

export async function getThread(
  profile: SessionProfile,
  threadId: string
): Promise<ThreadDetail | null> {
  const participant = await prisma.threadParticipant.findUnique({
    where: { threadId_userId: { threadId, userId: profile.id } },
  });
  if (!participant) return null;

  const thread = await prisma.thread.findFirst({
    where: { id: threadId, establishmentId: profile.establishmentId },
    include: {
      participants: { include: { user: { include: nameInclude } } },
      messages: {
        orderBy: { createdAt: "asc" },
        include: { author: { include: nameInclude } },
      },
    },
  });
  if (!thread) return null;

  return {
    id: thread.id,
    subject: thread.subject,
    unread: isUnread(
      profile,
      thread.messages.at(-1) ?? null,
      participant.lastReadAt
    ),
    participants: thread.participants
      .filter((p) => p.userId !== profile.id)
      .map((p) => toEntry(p.user)),
    messages: thread.messages.map((m) => ({
      id: m.id,
      body: m.body,
      createdAt: m.createdAt,
      authorId: m.authorId,
      authorName: userDisplayName(m.author),
      isMine: m.authorId === profile.id,
    })),
  };
}

/** Marks the given thread as read for the current user. */
export async function markThreadRead(profile: SessionProfile, threadId: string) {
  await prisma.threadParticipant.updateMany({
    where: { threadId, userId: profile.id },
    data: { lastReadAt: new Date() },
  });
}
