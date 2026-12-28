"use server";

import { revalidatePath } from "next/cache";
import { addChildWithCode, findPupilForCode, renewCode } from "@/lib/access-codes";
import { showCode, type AccessKind } from "@/lib/access-code-format";
import { logAudit } from "@/lib/audit";
import { requireActionProfile } from "@/lib/auth/session";
import { addChildSchema, type AddChildValues } from "@/lib/validation/access-code";

/** A new code, for one that was lost or a password that was forgotten. */
export async function giveNewCode(studentId: string, kind: AccessKind) {
  const profile = await requireActionProfile(
    "super_admin",
    "direction",
    "censeur",
    "enseignant",
    "parent"
  );
  if (typeof studentId !== "string" || (kind !== "pupil" && kind !== "parent")) {
    return { error: "invalid" as const };
  }
  const pupil = await findPupilForCode(profile, studentId, kind);
  if (!pupil) return { error: "forbidden" as const };
  const code = await renewCode(pupil.id, kind);
  await logAudit(profile, "new_code", "access_code", pupil.id, { kind });
  revalidatePath("/[locale]/access-codes", "page");
  return { matricule: pupil.matricule, code: showCode(code) };
}

/** A parent who already has an account adds another child. */
export async function addChild(values: AddChildValues) {
  const profile = await requireActionProfile("parent");
  const { guardianId } = profile;
  if (!guardianId) return { error: "no_record" as const };
  const parsed = addChildSchema.safeParse(values);
  if (!parsed.success) return { error: "code" as const };
  const result = await addChildWithCode(
    { ...profile, guardianId },
    parsed.data.matricule,
    parsed.data.code
  );
  if ("success" in result) revalidatePath("/", "layout");
  return result;
}
