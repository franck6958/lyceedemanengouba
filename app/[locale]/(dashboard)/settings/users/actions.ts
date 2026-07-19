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

export async function createUserAccount(values: CreateUserAccountValues) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = createUserAccountSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);

  let userId: string;
  try {
    const user = await prisma.user.create({
      data: {
        email: parsed.data.email,
        passwordHash,
        establishmentId: profile.establishmentId,
        role: parsed.data.role,
        sectionScope:
          parsed.data.section_scope && parsed.data.section_scope !== "BOTH"
            ? parsed.data.section_scope
            : null,
        staffId: parsed.data.staff_id || null,
        studentId: parsed.data.student_id || null,
      },
    });
    userId = user.id;
  } catch (error) {
    return { error: error instanceof Error ? error.message : "unknown" };
  }

  await logAudit(profile, "create", "user_account", userId, {
    role: parsed.data.role,
  });
  revalidatePath("/", "layout");
  return { success: true as const };
}
