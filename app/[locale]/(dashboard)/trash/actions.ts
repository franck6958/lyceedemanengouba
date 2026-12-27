"use server";

import { revalidatePath } from "next/cache";
import { logAudit } from "@/lib/audit";
import {
  ADMIN_ROLES,
  INTERNAL_ROLES,
  requireActionProfile,
} from "@/lib/auth/session";
import { auditType, eraseItem, restoreItem } from "@/lib/trash";

export async function restoreFromTrash(id: string) {
  const profile = await requireActionProfile(...INTERNAL_ROLES);
  let result: Awaited<ReturnType<typeof restoreItem>>;
  try {
    result = await restoreItem(profile, String(id));
  } catch (error) {
    console.error(error);
    return { error: "failed" as const };
  }
  if ("error" in result) return { error: result.error };
  const { kind, entityId, title } = result.item;
  await logAudit(profile, "restore", auditType(kind), entityId, { title });
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function eraseFromTrash(id: string) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const result = await eraseItem(profile, String(id));
  if ("error" in result) return { error: result.error };
  const { kind, entityId, title } = result.item;
  await logAudit(profile, "purge", auditType(kind), entityId, { title });
  revalidatePath("/", "layout");
  return { success: true as const };
}
