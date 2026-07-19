import "server-only";
import { prisma } from "@/lib/prisma";
import type { SessionProfile } from "@/lib/auth/session";

export async function logAudit(
  profile: SessionProfile,
  action: string,
  entityType: string,
  entityId?: string,
  metadata: Record<string, string | number | boolean | null> = {}
) {
  await prisma.auditLog.create({
    data: {
      establishmentId: profile.establishmentId,
      actorUserId: profile.id,
      action,
      entityType,
      entityId: entityId ?? null,
      metadata,
    },
  });
}
