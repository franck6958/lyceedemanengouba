import "server-only";
import { ADMIN_ROLES, type SessionProfile } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

/** The direction manages every announcement, the others only their own. */
export async function manageableAnnouncements(
  profile: SessionProfile,
  announcements: { id: string; authorId: string | null }[]
): Promise<Set<string>> {
  if (ADMIN_ROLES.includes(profile.role)) {
    return new Set(announcements.map((a) => a.id));
  }
  if (profile.staffId) {
    return new Set(
      announcements
        .filter((a) => a.authorId === profile.staffId)
        .map((a) => a.id)
    );
  }
  // Accounts without a staff record sign nothing: the audit log knows.
  const logs = await prisma.auditLog.findMany({
    where: {
      actorUserId: profile.id,
      action: "create",
      entityType: "announcement",
      entityId: { in: announcements.map((a) => a.id) },
    },
    select: { entityId: true },
  });
  return new Set(logs.flatMap((log) => log.entityId ?? []));
}
