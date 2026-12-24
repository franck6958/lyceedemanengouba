"use server";

import { revalidatePath } from "next/cache";
import { findClaimedChildren, findLinkOptions } from "@/lib/account-requests";
import { canManageRole, mapCreateError, STAFF_POSITIONS } from "@/lib/accounts";
import { logAudit } from "@/lib/audit";
import {
  requireActionProfile,
  ADMIN_ROLES,
  type SessionProfile,
} from "@/lib/auth/session";
import { tellDecision } from "@/lib/auth/request-decision";
import type { UserRole } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { NEW_STAFF as NEW_RECORD } from "@/lib/validation/users";

const RELATIONSHIP_LABELS: Record<string, { fr: string; en: string }> = {
  mother: { fr: "Mère", en: "Mother" },
  father: { fr: "Père", en: "Father" },
  guardian: { fr: "Tuteur", en: "Guardian" },
};

/** Accounts of the direction can only be accepted by a super_admin. */
function canAccept(profile: SessionProfile, role: UserRole): boolean {
  return (
    canManageRole(profile, role) &&
    (role !== "direction" || profile.role === "super_admin")
  );
}

class RequestError extends Error {}

/** Turns a request into an account, linked to an existing record or to a new
 *  one (linkId "new"). All or nothing. */
export async function acceptAccountRequest(requestId: string, linkId: string) {
  const profile = await requireActionProfile(...ADMIN_ROLES);

  let accepted;
  try {
    accepted = await prisma.$transaction(async (db) => {
      const request = await db.accountRequest.findFirst({
        where: { id: requestId, establishmentId: profile.establishmentId },
      });
      if (!request) throw new RequestError("request_gone");
      if (!canAccept(profile, request.role)) throw new RequestError("forbidden");
      // Deleting first makes a second, simultaneous click fail.
      const { count } = await db.accountRequest.deleteMany({
        where: { id: request.id },
      });
      if (count === 0) throw new RequestError("request_gone");

      const isParent = request.role === "parent";
      const children = isParent ? await findClaimedChildren(request, db) : [];
      const childIds = [...new Set(children.flatMap((c) => c.studentId ?? []))];
      if (isParent && childIds.length === 0) throw new RequestError("no_child");

      let recordId = linkId;
      if (linkId !== NEW_RECORD) {
        const options = await findLinkOptions(request, children, db);
        if (!options.some((o) => o.id === linkId)) throw new RequestError("invalid");
      } else {
        const person = {
          establishmentId: profile.establishmentId,
          firstName: request.firstName,
          lastName: request.lastName,
          email: request.email,
          phone: request.phone,
        };
        const position = STAFF_POSITIONS[request.role] ?? request.role;
        const record = isParent
          ? await db.guardian.create({ data: person })
          : await db.staff.create({
              data: {
                ...person,
                position: request.subject
                  ? `${position} (${request.subject})`
                  : position,
              },
            });
        recordId = record.id;
      }

      const relationship =
        RELATIONSHIP_LABELS[request.relationship ?? ""] ??
        RELATIONSHIP_LABELS.guardian;
      for (const studentId of childIds) {
        const isPrimary =
          (await db.studentGuardian.count({ where: { studentId } })) === 0;
        await db.studentGuardian.upsert({
          where: { studentId_guardianId: { studentId, guardianId: recordId } },
          create: {
            studentId,
            guardianId: recordId,
            relationship: request.locale === "en" ? relationship.en : relationship.fr,
            isPrimary,
          },
          update: {},
        });
      }

      const user = await db.user.create({
        data: {
          establishmentId: profile.establishmentId,
          email: request.email,
          passwordHash: request.passwordHash,
          googleId: request.googleId,
          role: request.role,
          preferredLocale: request.locale,
          staffId: isParent ? null : recordId,
          guardianId: isParent ? recordId : null,
        },
      });
      return { userId: user.id, request };
    });
  } catch (error) {
    if (error instanceof RequestError) return { error: error.message };
    return { error: mapCreateError(error) };
  }

  const { userId, request } = accepted;
  await logAudit(profile, "accept", "account_request", userId, {
    role: request.role,
    new_record: linkId === NEW_RECORD,
  });
  const notice = await tellDecision(request, "accepted");
  revalidatePath("/", "layout");
  return { success: true as const, notice };
}

export async function refuseAccountRequest(requestId: string) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const request = await prisma.accountRequest.findFirst({
    where: { id: requestId, establishmentId: profile.establishmentId },
  });
  if (!request) return { error: "request_gone" };
  if (!canAccept(profile, request.role)) return { error: "forbidden" };

  const children =
    request.role === "parent" ? await findClaimedChildren(request) : [];
  // Someone else may have just handled it: only one answer is sent.
  const { count } = await prisma.accountRequest.deleteMany({
    where: { id: request.id },
  });
  if (count === 0) return { error: "request_gone" };
  await logAudit(profile, "refuse", "account_request", request.id, {
    role: request.role,
  });
  const notice = await tellDecision(
    request,
    "refused",
    children.filter((c) => !c.studentId).map((c) => c.matricule)
  );
  revalidatePath("/", "layout");
  return { success: true as const, notice };
}
