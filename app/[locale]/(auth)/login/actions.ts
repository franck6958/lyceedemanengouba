"use server";

import { AuthError } from "next-auth";
import bcrypt from "bcryptjs";
import { getLocale } from "next-intl/server";
import { signIn } from "@/auth";
import { prisma } from "@/lib/prisma";
import {
  loginSchema,
  registerSchema,
  type LoginValues,
  type RegisterValues,
} from "@/lib/validation/auth";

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

export async function register(values: RegisterValues) {
  const parsed = registerSchema.safeParse(values);
  if (!parsed.success) {
    return { error: "invalid" as const };
  }

  // V1 is single-establishment; self-service sign-ups attach to it.
  const establishment = await prisma.establishment.findFirst();
  if (!establishment) {
    return { error: "no_establishment" as const };
  }

  const existing = await prisma.user.findUnique({
    where: { email: parsed.data.email },
  });
  if (existing) {
    return { error: "email_taken" as const };
  }

  const locale = await getLocale();
  const passwordHash = await bcrypt.hash(parsed.data.password, 12);

  try {
    await prisma.user.create({
      data: {
        email: parsed.data.email,
        passwordHash,
        establishmentId: establishment.id,
        // Self-registration is always the least-privileged role: no way for a
        // public sign-up to escalate. Elevated roles are assigned by an admin.
        role: "parent",
        preferredLocale: locale,
      },
    });
  } catch (error) {
    // Unique-constraint race (P2002) or any other write failure.
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      return { error: "email_taken" as const };
    }
    return { error: "unknown" as const };
  }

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
