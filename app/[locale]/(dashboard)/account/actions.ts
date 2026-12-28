"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { signIn } from "@/auth";
import { signInNameOf } from "@/lib/access-codes";
import { prisma } from "@/lib/prisma";
import { getSessionProfile } from "@/lib/auth/session";
import { serverPass } from "@/lib/auth/turnstile";
import { logAudit } from "@/lib/audit";
import { getOwnName } from "@/lib/user-name";
import {
  changePasswordSchema,
  displayNameSchema,
  type ChangePasswordValues,
} from "@/lib/validation/account";

export async function saveDisplayName(name: string) {
  const profile = await getSessionProfile();
  if (!profile) return { error: "unauthenticated" as const };
  const parsed = displayNameSchema.safeParse(name);
  if (!parsed.success) return { error: "invalid" as const };
  if (!(await getOwnName(profile)).editable) {
    return { error: "forbidden" as const };
  }

  await prisma.user.update({
    where: { id: profile.id },
    data: { displayName: parsed.data || null },
  });
  await logAudit(profile, "update", "user_display_name", profile.id);
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function changePassword(values: ChangePasswordValues) {
  const profile = await getSessionProfile();
  if (!profile) return { error: "unauthenticated" as const };

  const parsed = changePasswordSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  const user = await prisma.user.findUnique({ where: { id: profile.id } });
  if (!user) return { error: "unauthenticated" as const };

  const currentValid = await bcrypt.compare(
    parsed.data.currentPassword,
    user.passwordHash
  );
  if (!currentValid) return { error: "wrong_current" as const };

  const reused = await bcrypt.compare(
    parsed.data.newPassword,
    user.passwordHash
  );
  if (reused) return { error: "same_password" as const };

  const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash },
  });

  await logAudit(profile, "update", "user_password", user.id);

  // The password change revokes every existing session, including this one:
  // sign in again so only the user's other devices are disconnected.
  await signIn("credentials", {
    email: await signInNameOf(user),
    password: parsed.data.newPassword,
    captcha: serverPass(),
    pass: serverPass(),
    redirect: false,
  });

  return { success: true as const };
}
