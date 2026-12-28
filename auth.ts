import { createHash, randomBytes } from "crypto";
import type { JWT } from "@auth/core/jwt";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import bcrypt from "bcryptjs";
import { authConfig } from "@/auth.config";
import { findAccountWithoutEmail } from "@/lib/access-codes";
import { authFeatures } from "@/lib/auth/features";
import { isIdle } from "@/lib/auth/idle";
import { forgetGoogleProfile, rememberGoogleProfile } from "@/lib/auth/google-signup";
import { requestSource } from "@/lib/auth/keyed-hash";
import {
  hasFailedTooMuch,
  logFailure,
  logLock,
  logSignIn,
} from "@/lib/auth/sign-in-log";
import { passesTurnstile } from "@/lib/auth/turnstile";
import type { User as Account } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { RETIRED_ROLES } from "@/lib/roles";
import { loginSchema } from "@/lib/validation/auth";

// Brute-force protection: lock an account for LOCK_MINUTES after
// MAX_ATTEMPTS consecutive failed sign-ins.
const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

/** Compared with when there is no account to sign in to, so that the time the
 *  answer takes does not say so. The hash of a password nobody knows. */
let noAccount: Promise<string> | undefined;
const noAccountHash = () =>
  (noAccount ??= bcrypt.hash(randomBytes(32).toString("base64url"), 12));

/**
 * Counts a sign-in before its password is looked at, so that passwords tried
 * all at once can't exceed the limit. False while the account is locked. The
 * last try allowed locks it at once; a right password opens it again.
 */
async function countAttempt(id: string): Promise<boolean> {
  const open = {
    id,
    OR: [{ lockedUntil: null }, { lockedUntil: { lte: new Date() } }],
  };
  const counted = await prisma.user.updateMany({
    where: { ...open, failedLoginAttempts: { lt: MAX_ATTEMPTS - 1 } },
    data: { failedLoginAttempts: { increment: 1 } },
  });
  if (counted.count > 0) return true;
  const last = await prisma.user.updateMany({
    where: { ...open, failedLoginAttempts: { gte: MAX_ATTEMPTS - 1 } },
    data: {
      failedLoginAttempts: 0,
      lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000),
    },
  });
  return last.count > 0;
}

/**
 * Fingerprint of the stored password hash, kept in the (encrypted) session
 * token. It changes with the password, which revokes older sessions.
 */
function credentialVersion(passwordHash: string): string {
  return createHash("sha256").update(passwordHash).digest("base64url");
}

/** Closed by the school, or left with a role that no longer exists. */
const isClosed = (account: Pick<Account, "disabledAt" | "role">) =>
  account.disabledAt !== null || RETIRED_ROLES.includes(account.role);

/** What the session keeps of an account. */
function sessionUser(user: Account) {
  return {
    id: user.id,
    email: user.email,
    establishmentId: user.establishmentId,
    role: user.role,
    sectionScope: user.sectionScope,
    staffId: user.staffId,
    studentId: user.studentId,
    guardianId: user.guardianId,
    preferredLocale: user.preferredLocale,
    credentialVersion: credentialVersion(user.passwordHash),
  };
}

/** An inspector's account is open from its first day until the school closes
 *  it, or until its last day when it has one. */
export const inspectorMayEnter = (
  access: { startsOn: Date; endsOn: Date | null } | null
) => {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Douala",
  }).format(new Date());
  return (
    !!access &&
    access.startsOn.toISOString().slice(0, 10) <= today &&
    (!access.endsOn || today <= access.endsOn.toISOString().slice(0, 10))
  );
};

/**
 * The session as the account is now, or null when it has ended: the account was
 * closed or deleted, or its password changed. Role and link changes apply at
 * once instead of at the next sign-in. Every token has to go through here
 * before it is believed.
 */
export async function refreshToken(token: JWT): Promise<JWT | null> {
  if (!token.sub) return null;
  const account = await prisma.user.findUnique({
    where: { id: token.sub },
    select: {
      email: true,
      passwordHash: true,
      disabledAt: true,
      establishmentId: true,
      role: true,
      sectionScope: true,
      staffId: true,
      studentId: true,
      guardianId: true,
      preferredLocale: true,
      inspectorAccess: { select: { startsOn: true, endsOn: true } },
    },
  });
  if (
    !account ||
    isClosed(account) ||
    isIdle(account.role, token.iat) ||
    (account.role === "inspecteur" &&
      !inspectorMayEnter(account.inspectorAccess)) ||
    token.credentialVersion !== credentialVersion(account.passwordHash)
  ) {
    return null;
  }

  token.email = account.email;
  token.establishmentId = account.establishmentId;
  token.role = account.role;
  token.sectionScope = account.sectionScope;
  token.staffId = account.staffId;
  token.studentId = account.studentId;
  token.guardianId = account.guardianId;
  token.preferredLocale = account.preferredLocale;
  return token;
}

class CaptchaError extends CredentialsSignin {
  code = "captcha";
}

/** Too many wrong passwords from this connection (sign-in-log.ts). */
class TooManyError extends CredentialsSignin {
  code = "too_many";
}

/**
 * The account behind a Google identity. The first time, it is recognised by its
 * address, which Google has verified; from then on by Google's identifier.
 */
async function findGoogleAccount(
  googleId: string,
  email: string
): Promise<Account | null> {
  const known = await prisma.user.findUnique({ where: { googleId } });
  if (known) return known;
  const match = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" }, googleId: null },
  });
  return (
    match &&
    prisma.user.update({ where: { id: match.id }, data: { googleId } })
  );
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: {
        email: {},
        password: {},
        captcha: {},
      },
      authorize: async (credentials) => {
        // Checked here because this can be called without the sign-in page.
        if (!(await passesTurnstile(credentials.captcha, "login"))) {
          throw new CaptchaError();
        }
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const source = await requestSource();
        if (await hasFailedTooMuch(source)) throw new TooManyError();

        // Accounts from sign-up requests are stored in lower case; phones like
        // to capitalise the first letter.
        const { email } = parsed.data;
        // Families who opened their account with a code may have no address.
        const user = email.includes("@")
          ? ((await prisma.user.findUnique({ where: { email } })) ??
            (await prisma.user.findUnique({
              where: { email: email.toLowerCase() },
            })))
          : await findAccountWithoutEmail(email);
        // Unknown, closed by the administration, or locked for a while.
        if (!user || isClosed(user) || !(await countAttempt(user.id))) {
          await bcrypt.compare(parsed.data.password, await noAccountHash());
          await logFailure(user, source);
          return null;
        }

        const valid = await bcrypt.compare(
          parsed.data.password,
          user.passwordHash
        );
        if (!valid) {
          await logFailure(user, source);
          const now = await prisma.user.findUnique({
            where: { id: user.id },
            select: { lockedUntil: true },
          });
          if (now?.lockedUntil && now.lockedUntil > new Date()) {
            await logLock(user, source);
          }
          return null;
        }

        // The right password: clear the failure counters.
        await prisma.user.update({
          where: { id: user.id },
          data: { failedLoginAttempts: 0, lockedUntil: null },
        });

        if (user.role === "inspecteur") {
          const access = await prisma.inspectorAccess.findUnique({
            where: { userId: user.id },
          });
          if (!inspectorMayEnter(access)) return null;
        }

        await logSignIn(user, source, "password");
        return sessionUser(user);
      },
    }),
    ...(authFeatures().google
      ? [Google({ authorization: { params: { prompt: "select_account" } } })]
      : []),
  ],
  callbacks: {
    ...authConfig.callbacks,
    signIn: async ({ account, profile, user }) => {
      if (account?.provider !== "google") return true;
      const email = profile?.email?.toLowerCase();
      if (!profile?.sub || !email || profile.email_verified !== true) {
        return "/login?error=google";
      }
      const found = await findGoogleAccount(profile.sub, email);
      if (found && isClosed(found)) return "/login?error=google";
      if (found) {
        // The session is made from this object, right after.
        Object.assign(user, sessionUser(found));
        await forgetGoogleProfile();
        await logSignIn(found, await requestSource(), "google");
        return true;
      }
      // An account exists, but it belongs to another Google identity.
      const taken = await prisma.user.count({
        where: { email: { equals: email, mode: "insensitive" } },
      });
      if (taken > 0) return "/login?error=google";
      const pending = await prisma.accountRequest.count({ where: { email } });
      if (pending > 0) return "/login?error=pending";
      await rememberGoogleProfile({
        googleId: profile.sub,
        email,
        firstName: profile.given_name ?? "",
        lastName: profile.family_name ?? "",
      });
      return "/login/google";
    },
    jwt: async ({ token, user }) => {
      if (user) {
        token.sub = user.id;
        // Google also gives these; the session has no use for them.
        delete token.name;
        delete token.picture;
        token.email = user.email;
        return authConfig.callbacks.jwt({ token, user });
      }

      // Whenever a page or an action reads the session.
      return refreshToken(token);
    },
  },
});
