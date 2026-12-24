import "server-only";
import { prisma } from "@/lib/prisma";
import { ADMIN_ROLES, type SessionProfile } from "@/lib/auth/session";

/** In-app notifications belong to the guardian record behind the account. */
function inboxFilter(profile: SessionProfile & { guardianId: string }) {
  return {
    establishmentId: profile.establishmentId,
    guardianId: profile.guardianId,
    channel: "app" as const,
  };
}

function hasInbox(
  profile: SessionProfile
): profile is SessionProfile & { guardianId: string } {
  return profile.role === "parent" && !!profile.guardianId;
}

export type UnreadNotifications = {
  count: number;
  latest: { id: string; subject: string } | null;
};

/** Parents: messages not yet read. Direction: account requests waiting. */
export async function getUnreadNotifications(
  profile: SessionProfile
): Promise<UnreadNotifications> {
  if (ADMIN_ROLES.includes(profile.role)) return getWaitingRequests(profile);
  if (!hasInbox(profile)) return { count: 0, latest: null };
  const where = { ...inboxFilter(profile), readAt: null };
  const [count, latest] = await Promise.all([
    prisma.notification.count({ where }),
    prisma.notification.findFirst({
      where,
      orderBy: { createdAt: "desc" },
      select: { id: true, subject: true },
    }),
  ]);
  return {
    count,
    latest: latest && { id: latest.id, subject: latest.subject ?? "" },
  };
}

async function getWaitingRequests(
  profile: SessionProfile
): Promise<UnreadNotifications> {
  const where = { establishmentId: profile.establishmentId };
  const [count, latest] = await Promise.all([
    prisma.accountRequest.count({ where }),
    prisma.accountRequest.findFirst({
      where,
      orderBy: { createdAt: "desc" },
      select: { id: true, firstName: true, lastName: true },
    }),
  ]);
  return {
    count,
    latest: latest && {
      id: latest.id,
      subject: `${latest.firstName} ${latest.lastName}`,
    },
  };
}

export async function getInbox(profile: SessionProfile, take = 100) {
  if (!hasInbox(profile)) return [];
  return prisma.notification.findMany({
    where: inboxFilter(profile),
    orderBy: { createdAt: "desc" },
    take,
  });
}

/** Marks as read what was on screen, not what arrived in the meantime. */
export async function markInboxRead(profile: SessionProfile, upTo: Date) {
  if (!hasInbox(profile)) return;
  await prisma.notification.updateMany({
    where: { ...inboxFilter(profile), readAt: null, createdAt: { lte: upTo } },
    data: { readAt: new Date() },
  });
}
