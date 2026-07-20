"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { requireActionProfile, ADMIN_ROLES } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import {
  createUserAccountSchema,
  type CreateUserAccountValues,
} from "@/lib/validation/users";

/** Map a Prisma unique-constraint failure to a stable, translatable error code. */
function mapCreateError(error: unknown): string {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  ) {
    const target = (error as { meta?: { target?: unknown } }).meta?.target;
    const fields = Array.isArray(target)
      ? target.map(String)
      : [String(target ?? "")];
    if (fields.some((f) => f.includes("email"))) return "email_taken";
    if (fields.some((f) => f.includes("staffId"))) return "staff_linked";
    if (fields.some((f) => f.includes("studentId"))) return "student_linked";
    if (fields.some((f) => f.includes("guardianId"))) return "guardian_linked";
  }
  return "unknown";
}

export async function createUserAccount(values: CreateUserAccountValues) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = createUserAccountSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  const { role } = parsed.data;
  const passwordHash = await bcrypt.hash(parsed.data.password, 12);

  // Only ever persist the link that belongs to the selected role, so a link
  // left over in the form from a previous role choice can't leak through.
  let userId: string;
  try {
    const user = await prisma.user.create({
      data: {
        email: parsed.data.email,
        passwordHash,
        establishmentId: profile.establishmentId,
        role,
        sectionScope:
          parsed.data.section_scope && parsed.data.section_scope !== "BOTH"
            ? parsed.data.section_scope
            : null,
        staffId:
          role === "eleve" || role === "parent"
            ? null
            : parsed.data.staff_id || null,
        studentId: role === "eleve" ? parsed.data.student_id || null : null,
        guardianId: role === "parent" ? parsed.data.guardian_id || null : null,
      },
    });
    userId = user.id;
  } catch (error) {
    return { error: mapCreateError(error) };
  }

  await logAudit(profile, "create", "user_account", userId, { role });
  revalidatePath("/", "layout");
  return { success: true as const };
}
