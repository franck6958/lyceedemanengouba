import "server-only";
import { prisma } from "@/lib/prisma";
import { INTERNAL_ROLES, type SessionProfile } from "@/lib/auth/session";
import {
  messageStatus,
  type Contact,
  type DirectoryEntry,
  type ThreadDetail,
  type ThreadListItem,
} from "@/lib/messaging-types";
import { contactPhotoUrl } from "@/lib/profile-photo";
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

const contactSelect = {
  id: true,
  role: true,
  lastSeenAt: true,
  photo: { select: { updatedAt: true } },
  ...nameSelect,
} as const;

const toEntry = (
  u: NamedUser & {
    id: string;
    role: UserRole;
    photo: { updatedAt: Date } | null;
  }
): DirectoryEntry => ({
  id: u.id,
  name: userDisplayName(u),
  role: u.role,
  photoUrl: contactPhotoUrl(u.id, u.photo),
});

const participantSelect = {
  userId: true,
  lastReadAt: true,
  user: { select: contactSelect },
} as const;

/** The other people of a conversation. */
function toContacts(
  profile: SessionProfile,
  participants: {
    userId: string;
    lastReadAt: Date | null;
    user: Parameters<typeof toEntry>[0] & { lastSeenAt: Date | null };
  }[]
): Contact[] {
  return participants
    .filter((p) => p.userId !== profile.id)
    .map((p) => ({
      ...toEntry(p.user),
      lastReadAt: p.lastReadAt,
      lastSeenAt: p.user.lastSeenAt,
    }));
}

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
    select: contactSelect,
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

/** Messages from others since the reader last looked, by conversation. */
async function getUnreadCounts(userId: string): Promise<Map<string, number>> {
  const rows = await prisma.$queryRaw<{ threadId: string; count: number }[]>`
    SELECT p."threadId", COUNT(*)::int AS "count"
    FROM "ThreadParticipant" p
    JOIN "Message" m ON m."threadId" = p."threadId"
    WHERE p."userId" = ${userId}
      AND m."authorId" <> ${userId}
      AND (p."lastReadAt" IS NULL OR m."createdAt" > p."lastReadAt")
    GROUP BY p."threadId"`;
  return new Map(rows.map((r) => [r.threadId, r.count]));
}

export async function getUserThreads(
  profile: SessionProfile
): Promise<ThreadListItem[]> {
  const [parts, unreadCounts] = await Promise.all([
    prisma.threadParticipant.findMany({
      where: { userId: profile.id },
      select: {
        lastReadAt: true,
        thread: {
          select: {
            id: true,
            subject: true,
            lastMessageAt: true,
            participants: { select: participantSelect },
            messages: {
              orderBy: { createdAt: "desc" },
              take: 1,
              select: {
                body: true,
                createdAt: true,
                authorId: true,
                attachments: { select: { name: true }, take: 1 },
              },
            },
          },
        },
      },
      orderBy: { thread: { lastMessageAt: "desc" } },
    }),
    getUnreadCounts(profile.id),
  ]);

  return parts.map(({ thread: t, lastReadAt }) => {
    const last = t.messages[0] ?? null;
    const lastIsMine = last?.authorId === profile.id;
    const participants = toContacts(profile, t.participants);
    const unread = isUnread(profile, last, lastReadAt);
    return {
      id: t.id,
      subject: t.subject,
      lastMessageAt: t.lastMessageAt,
      preview: last ? messagePreview(last).slice(0, 120) : "",
      previewIsFile: !!last && !last.body,
      lastIsMine,
      lastStatus:
        last && lastIsMine ? messageStatus(last.createdAt, participants) : null,
      participants,
      unread,
      unreadCount: unread ? (unreadCounts.get(t.id) ?? 1) : 0,
    };
  });
}

/** Its text or, for a file sent alone, the name of the file. */
export function messagePreview(message: {
  body: string;
  attachments: { name: string }[];
}): string {
  return message.body || (message.attachments[0]?.name ?? "");
}

export async function getThread(
  profile: SessionProfile,
  threadId: string
): Promise<ThreadDetail | null> {
  const thread = await prisma.thread.findFirst({
    where: {
      id: threadId,
      establishmentId: profile.establishmentId,
      participants: { some: { userId: profile.id } },
    },
    select: {
      id: true,
      subject: true,
      participants: { select: participantSelect },
      messages: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          body: true,
          createdAt: true,
          authorId: true,
          author: { select: nameSelect },
          // Never the content: files are loaded one by one.
          attachments: {
            orderBy: { createdAt: "asc" },
            select: {
              id: true,
              name: true,
              mime: true,
              size: true,
              width: true,
              height: true,
            },
          },
        },
      },
    },
  });
  if (!thread) return null;
  const mine = thread.participants.find((p) => p.userId === profile.id);

  return {
    id: thread.id,
    subject: thread.subject,
    unread: isUnread(
      profile,
      thread.messages.at(-1) ?? null,
      mine?.lastReadAt ?? null
    ),
    participants: toContacts(profile, thread.participants),
    messages: thread.messages.map(({ author, ...m }) => ({
      ...m,
      authorName: userDisplayName(author),
      isMine: m.authorId === profile.id,
    })),
  };
}

const SEEN_EVERY_MS = 20_000;

/** Notes that the account has the app open: its contacts see it online, and
 *  their messages as received. */
export async function touchPresence(userId: string) {
  const now = new Date();
  await prisma.user.updateMany({
    where: {
      id: userId,
      OR: [
        { lastSeenAt: null },
        { lastSeenAt: { lt: new Date(now.getTime() - SEEN_EVERY_MS) } },
      ],
    },
    data: { lastSeenAt: now },
  });
}

/** Marks the given thread as read for the current user. */
export async function markThreadRead(profile: SessionProfile, threadId: string) {
  await prisma.threadParticipant.updateMany({
    where: { threadId, userId: profile.id },
    data: { lastReadAt: new Date() },
  });
}
