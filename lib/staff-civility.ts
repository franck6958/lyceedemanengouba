import "server-only";
import type { SessionProfile } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import type { CivilityValues } from "@/lib/validation/staff";

/**
 * Fills in the civility of several staff members at once. Only where it is
 * missing: a list left open must not undo what was entered since.
 */
export async function fillCivilities(profile: SessionProfile, values: CivilityValues) {
  const { id: actorUserId, establishmentId } = profile;
  return prisma.$transaction(async (tx) => {
    const filled = [];
    for (const civility of ["M.", "Mme"] as const) {
      const ids = values.filter((v) => v.civility === civility).map((v) => v.id);
      filled.push(
        ...(await tx.staff.updateManyAndReturn({
          where: { establishmentId, id: { in: ids }, civility: null },
          data: { civility },
          select: { id: true, civility: true },
        }))
      );
    }
    await tx.auditLog.createMany({
      data: filled.map(({ id, civility }) => ({
        establishmentId,
        actorUserId,
        action: "update",
        entityType: "staff",
        entityId: id,
        metadata: { civility },
      })),
    });
    return filled.length;
  });
}
