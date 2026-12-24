"use server";

import { AuthError } from "next-auth";
import { getLocale } from "next-intl/server";
import { signIn } from "@/auth";
import { loginSchema, type LoginValues } from "@/lib/validation/auth";

export async function login(values: LoginValues) {
  const parsed = loginSchema.safeParse(values);
  if (!parsed.success) {
    return { error: "invalid" as const };
  }

  const locale = await getLocale();

  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: `/${locale}/dashboard`,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: "invalid_credentials" as const };
    }
    throw error;
  }
}

// Signing up (signup-actions.ts) only files a request. Accounts are created by an
// administrator from Settings → Users & Roles, where each one is linked to its
// staff / student / guardian record: open sign-up used to produce orphan parent
// accounts (empty portal) and let anyone attach to the school.
