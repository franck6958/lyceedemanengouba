"use server";

import { AuthError, CredentialsSignin } from "next-auth";
import { getLocale } from "next-intl/server";
import { signIn } from "@/auth";
import { loginSchema, type LoginValues } from "@/lib/validation/auth";

export async function login(values: LoginValues, captcha: string) {
  const parsed = loginSchema.safeParse(values);
  if (!parsed.success) {
    return { error: "invalid" as const };
  }

  const locale = await getLocale();

  try {
    // The anti-robot check happens in auth.ts, which can also be reached
    // without this action.
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      captcha,
      redirectTo: `/${locale}/dashboard`,
    });
  } catch (error) {
    if (error instanceof CredentialsSignin && error.code === "captcha") {
      return { error: "captcha" as const };
    }
    if (error instanceof CredentialsSignin && error.code === "too_many") {
      return { error: "too_many" as const };
    }
    if (error instanceof AuthError) {
      return { error: "invalid_credentials" as const };
    }
    throw error;
  }
}

/** Known addresses are signed in; new ones go on to the sign-up form. */
export async function continueWithGoogle() {
  const locale = await getLocale();
  await signIn("google", { redirectTo: `/${locale}/dashboard` });
}

// Signing up (signup-actions.ts) only files a request, with Google or without.
// Accounts are created by an administrator from Settings → Users & Roles, where
// each one is linked to its staff / student / guardian record: open sign-up used
// to produce orphan parent accounts (empty portal) and let anyone attach to the
// school.
