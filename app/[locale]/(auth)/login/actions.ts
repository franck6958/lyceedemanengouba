"use server";

import { AuthError, CredentialsSignin } from "next-auth";
import { getLocale } from "next-intl/server";
import { signIn } from "@/auth";
import { serverPass, stepPass } from "@/lib/auth/turnstile";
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
      code: parsed.data.code ?? "",
      captcha,
      redirectTo: `/${locale}/dashboard`,
    });
  } catch (error) {
    if (error instanceof CredentialsSignin && error.code === "captcha") {
      return { error: "captcha" as const };
    }
    const code = error instanceof CredentialsSignin && error.code;
    if (code === "code_needed") {
      return { error: code, pass: stepPass(parsed.data.email) } as const;
    }
    if (code === "too_many" || code === "wrong_code") {
      return { error: code } as const;
    }
    if (error instanceof AuthError) {
      return { error: "invalid_credentials" as const };
    }
    throw error;
  }
}

/** The second step, for someone who has just come back from Google. */
export async function confirmGoogle(code: string) {
  const locale = await getLocale();
  try {
    await signIn("credentials", {
      google: "1",
      code: typeof code === "string" ? code.slice(0, 40) : "",
      captcha: serverPass(),
      redirectTo: `/${locale}/dashboard`,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      const wrong = error instanceof CredentialsSignin && error.code === "wrong_code";
      return { error: wrong ? ("wrong_code" as const) : ("expired" as const) };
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
