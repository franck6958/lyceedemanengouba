"use server";

import { revalidatePath } from "next/cache";
import { logAudit } from "@/lib/audit";
import { getSessionProfile } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { canSign } from "@/lib/seal-rules";
import { readStamp } from "@/lib/signatures";

/** Always the signed-in person's own: nobody can sign for someone else. */
async function signer() {
  const profile = await getSessionProfile();
  return profile && canSign(profile.role) ? profile : null;
}

export async function saveOwnSignature(formData: FormData) {
  const profile = await signer();
  if (!profile) return { error: "forbidden" as const };
  const stamp = await readStamp(formData);
  if (!stamp) return { error: "invalid" as const };

  const { kind, data } = stamp;
  await prisma.userSignature.upsert({
    where: { userId_kind: { userId: profile.id, kind } },
    create: { userId: profile.id, kind, data },
    update: { data },
  });
  await logAudit(profile, "update", "user_signature", profile.id, { kind });
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function removeOwnSignature(kind: "signature" | "seal") {
  const profile = await signer();
  if (!profile) return { error: "forbidden" as const };
  if (kind !== "signature" && kind !== "seal") {
    return { error: "invalid" as const };
  }
  await prisma.userSignature.deleteMany({ where: { userId: profile.id, kind } });
  await logAudit(profile, "delete", "user_signature", profile.id, { kind });
  revalidatePath("/", "layout");
  return { success: true as const };
}
