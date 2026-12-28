"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { countAttempt, forgetAttempt, signIn } from "@/auth";
import { signInNameOf } from "@/lib/access-codes";
import { logAudit } from "@/lib/audit";
import {
  deleteSecondFactor,
  enableSecondFactor,
  mayHaveSecondFactor,
  prepareSecondFactor,
  takeSecondFactor,
} from "@/lib/auth/second-factor";
import { getSessionProfile } from "@/lib/auth/session";
import { otpauthUrl } from "@/lib/auth/totp";
import { serverPass } from "@/lib/auth/turnstile";
import { prisma } from "@/lib/prisma";
import { qrCode } from "@/lib/qr";

/** The account, for someone who gives its password again: a session left open
 *  is not enough to touch the second step. */
async function owner(password: string) {
  const profile = await getSessionProfile();
  if (!profile) return { error: "unauthenticated" as const };
  if (!mayHaveSecondFactor(profile.role)) return { error: "forbidden" as const };
  if (typeof password !== "string" || password.length > 500) {
    return { error: "wrong_password" as const };
  }
  const user = await prisma.user.findUnique({ where: { id: profile.id } });
  if (!user) return { error: "unauthenticated" as const };
  // Counted like a sign-in, so that neither the password nor the code can be
  // guessed from a session left open. Signing back in clears the count.
  const attempt = await countAttempt(user.id);
  if (!attempt) return { error: "locked" as const };
  if (!(await bcrypt.compare(password, user.passwordHash))) {
    return { error: "wrong_password" as const };
  }
  /** The change has ended every session: this one starts again. */
  const signBackIn = async () =>
    signIn("credentials", {
      email: await signInNameOf(user),
      password,
      captcha: serverPass(),
      pass: serverPass(),
      redirect: false,
    });
  return { profile, user, attempt, signBackIn };
}

export async function startSecondFactor(password: string) {
  const own = await owner(password);
  if ("error" in own) return { error: own.error };
  await forgetAttempt(own.user.id, own.attempt);
  const key = await prepareSecondFactor(own.user.id);
  if (!key) return { error: "already_on" as const };
  const url = otpauthUrl(key, own.user.email ?? own.user.id);
  return { key, url, qr: qrCode(url) };
}

export async function confirmSecondFactor(password: string, code: string) {
  const own = await owner(password);
  if ("error" in own) return { error: own.error };
  const recovery = await enableSecondFactor(own.user.id, String(code));
  if (!recovery) return { error: "wrong_code" as const };
  await logAudit(own.profile, "add_second_factor", "user_account", own.user.id);
  await own.signBackIn();
  revalidatePath("/", "layout");
  return { recovery };
}

export async function removeSecondFactor(password: string, code: string) {
  const own = await owner(password);
  if ("error" in own) return { error: own.error };
  if (!(await takeSecondFactor(own.user.id, String(code)))) {
    return { error: "wrong_code" as const };
  }
  await deleteSecondFactor(own.user.id);
  await logAudit(own.profile, "remove_second_factor", "user_account", own.user.id);
  await own.signBackIn();
  revalidatePath("/", "layout");
  return { success: true as const };
}
