import "server-only";
import { cookies } from "next/headers";
import { decode, encode } from "next-auth/jwt";

const COOKIE = "google-signup";
const MAX_AGE = 30 * 60;

export type GoogleProfile = {
  googleId: string;
  email: string;
  firstName: string;
  lastName: string;
};

/**
 * Someone Google knows but the school doesn't yet: their verified identity is
 * kept, encrypted, while they fill in the rest of the sign-up form.
 */
export async function rememberGoogleProfile(profile: GoogleProfile) {
  const value = await encode({
    token: profile,
    secret: process.env.AUTH_SECRET!,
    salt: COOKIE,
    maxAge: MAX_AGE,
  });
  (await cookies()).set(COOKIE, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function readGoogleProfile(): Promise<GoogleProfile | null> {
  const value = (await cookies()).get(COOKIE)?.value;
  if (!value) return null;
  try {
    const token = await decode<GoogleProfile>({
      token: value,
      secret: process.env.AUTH_SECRET!,
      salt: COOKIE,
    });
    if (!token) return null;
    const { googleId, email, firstName, lastName } = token;
    return { googleId, email, firstName, lastName };
  } catch {
    return null;
  }
}

export async function forgetGoogleProfile() {
  (await cookies()).delete(COOKIE);
}
