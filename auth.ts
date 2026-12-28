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
import {
  forgetSecondStep,
  readSecondStep,
  rememberSecondStep,
  takeSecondFactor,
} from "@/lib/auth/second-factor";
import { isServerPass, isStepPass, passesTurnstile } from "@/lib/auth/turnstile";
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
 * last try allowed locks it at once; signing in opens it again. One statement:
 * a sign-in that clears the mistakes meanwhile must not get this one refused.
 */
export async function countAttempt(id: string): Promise<"counted" | "last" | false> {
  const now = new Date();
  const until = new Date(now.getTime() + LOCK_MINUTES * 60_000);
  const [counted] = await prisma.$queryRaw<{ failedLoginAttempts: number }[]>`
    UPDATE "User" SET
      "failedLoginAttempts" = CASE
        WHEN "failedLoginAttempts" >= ${MAX_ATTEMPTS - 1} THEN 0
        ELSE "failedLoginAttempts" + 1 END,
      "lockedUntil" = CASE
        WHEN "failedLoginAttempts" >= ${MAX_ATTEMPTS - 1} THEN ${until}::timestamp
        ELSE "lockedUntil" END
    WHERE "id" = ${id} AND ("lockedUntil" IS NULL OR "lockedUntil" <= ${now}::timestamp)
    RETURNING "failedLoginAttempts"`;
  if (!counted) return false;
  return counted.failedLoginAttempts === 0 ? "last" : "counted";
}

/** The password was right and the code is still to be given: not a mistake. */
export async function forgetAttempt(id: string, attempt: "counted" | "last") {
  if (attempt === "last") {
    await prisma.user.update({
      where: { id },
      data: { failedLoginAttempts: MAX_ATTEMPTS - 1, lockedUntil: null },
    });
  } else {
    await prisma.user.updateMany({
      where: { id, failedLoginAttempts: { gt: 0 } },
      data: { failedLoginAttempts: { decrement: 1 } },
    });
  }
}

/**
 * Fingerprint of the stored password hash, kept in the (encrypted) session
 * token. It changes with the password, and when the second step is turned on or
 * off, which revokes older sessions.
 */
function credentialVersion(passwordHash: string, secondStepSince?: Date | null): string {
  return createHash("sha256")
    .update(passwordHash + (secondStepSince?.toISOString() ?? ""))
    .digest("base64url");
}

type AccountWithStep = Account & { secondFactor: { enabledAt: Date | null } | null };
const withStep = { secondFactor: { select: { enabledAt: true } } };

/** Closed by the school, or left with a role that no longer exists. */
const isClosed = (account: Pick<Account, "disabledAt" | "role">) =>
  account.disabledAt !== null || RETIRED_ROLES.includes(account.role);

/** Accounts opened with a code are the families': they have no second step.
 *  Read all the same, so that none is ever skipped by mistake. */
const readStep = async (account: Account | null): Promise<AccountWithStep | null> =>
  account &&
  prisma.user.findUnique({ where: { id: account.id }, include: withStep });

/** What the session keeps of an account. */
function sessionUser(user: AccountWithStep) {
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
    credentialVersion: credentialVersion(user.passwordHash, user.secondFactor?.enabledAt),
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
      ...withStep,
      inspectorAccess: { select: { startsOn: true, endsOn: true } },
    },
  });
  if (
    !account ||
    isClosed(account) ||
    isIdle(account.role, token.iat) ||
    (account.role === "inspecteur" &&
      !inspectorMayEnter(account.inspectorAccess)) ||
    token.credentialVersion !== credentialVersion(account.passwordHash, account.secondFactor?.enabledAt)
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

/** The password is right; the code of the second step is missing, or wrong. */
class CodeNeededError extends CredentialsSignin {
  code = "code_needed";
}
class WrongCodeError extends CredentialsSignin {
  code = "wrong_code";
}

/** Writes a mistake down, and the lock it may have caused. */
async function noteMistake(user: Account, source: string | null) {
  await logFailure(user, source);
  const now = await prisma.user.findUnique({
    where: { id: user.id },
    select: { lockedUntil: true },
  });
  if (now?.lockedUntil && now.lockedUntil > new Date()) await logLock(user, source);
}

/** The person is who they say: clears the mistakes and opens the session. */
async function welcome(
  user: AccountWithStep,
  source: string | null,
  via: "password" | "google",
  step?: "phone" | "recovery"
) {
  if (user.role === "inspecteur") {
    const access = await prisma.inspectorAccess.findUnique({ where: { userId: user.id } });
    if (!inspectorMayEnter(access)) return null;
  }
  await prisma.user.update({
    where: { id: user.id },
    data: { failedLoginAttempts: 0, lockedUntil: null },
  });
  await logSignIn(user, source, via, step);
  return sessionUser(user);
}

/**
 * The account behind a Google identity. The first time, it is recognised by its
 * address, which Google has verified; from then on by Google's identifier.
 */
async function findGoogleAccount(
  googleId: string,
  email: string
): Promise<AccountWithStep | null> {
  const known = await prisma.user.findUnique({ where: { googleId }, include: withStep });
  if (known) return known;
  const match = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" }, googleId: null },
  });
  return (
    match &&
    prisma.user.update({ where: { id: match.id }, data: { googleId }, include: withStep })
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
        code: {},
        google: {},
        pass: {},
      },
      authorize: async (credentials) => {
        // Checked here because this can be called without the sign-in page.
        // Wrong codes are counted below, as wrong passwords are.
        const checked =
          !!credentials.code && isStepPass(credentials.captcha, credentials.email);
        if (!checked && !(await passesTurnstile(credentials.captcha, "login"))) {
          throw new CaptchaError();
        }
        // The server signs its owner back in after a change on their account:
        // not a guess, whatever happened on this connection.
        const trusted = isServerPass(String(credentials.pass ?? ""));
        const source = await requestSource();
        if (!trusted && (await hasFailedTooMuch(source))) throw new TooManyError();

        if (credentials.google) {
          // Google has recognised them: an encrypted cookie says who.
          const id = await readSecondStep();
          const user =
            id && (await prisma.user.findUnique({ where: { id }, include: withStep }));
          if (!user || isClosed(user) || !user.secondFactor?.enabledAt) return null;
          if (!(await countAttempt(user.id))) return null;
          const step = await takeSecondFactor(user.id, String(credentials.code ?? ""));
          if (!step) {
            await noteMistake(user, source);
            throw new WrongCodeError();
          }
          await forgetSecondStep();
          return welcome(user, source, "google", step);
        }

        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        // Accounts from sign-up requests are stored in lower case; phones like
        // to capitalise the first letter.
        const { email, code } = parsed.data;
        const byEmail = (address: string) =>
          prisma.user.findUnique({ where: { email: address }, include: withStep });
        // Families who opened their account with a code may have no address.
        const user = email.includes("@")
          ? ((await byEmail(email)) ?? (await byEmail(email.toLowerCase())))
          : await readStep(await findAccountWithoutEmail(email));
        // Unknown, closed by the administration, or locked for a while.
        const attempt = user && !isClosed(user) && (await countAttempt(user.id));
        if (!attempt) {
          await bcrypt.compare(parsed.data.password, await noAccountHash());
          await logFailure(user, source);
          return null;
        }

        if (!(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
          await noteMistake(user, source);
          return null;
        }

        if (!user.secondFactor?.enabledAt || trusted) {
          return welcome(user, source, "password");
        }
        if (!code) {
          await forgetAttempt(user.id, attempt);
          throw new CodeNeededError();
        }
        const step = await takeSecondFactor(user.id, code);
        if (!step) {
          await noteMistake(user, source);
          throw new WrongCodeError();
        }
        return welcome(user, source, "password", step);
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
      if (found?.secondFactor?.enabledAt) {
        await forgetGoogleProfile();
        await rememberSecondStep(found.id);
        return "/login/verify";
      }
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
