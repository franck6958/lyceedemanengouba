import { createHash } from "crypto";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { loginSchema } from "@/lib/validation/auth";

// Brute-force protection: lock an account for LOCK_MINUTES after
// MAX_ATTEMPTS consecutive failed sign-ins.
const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

/**
 * Fingerprint of the stored password hash, kept in the (encrypted) session
 * token. It changes with the password, which revokes older sessions.
 */
function credentialVersion(passwordHash: string): string {
  return createHash("sha256").update(passwordHash).digest("base64url");
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      credentials: {
        email: {},
        password: {},
      },
      authorize: async (credentials) => {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        // Accounts from sign-up requests are stored in lower case; phones like
        // to capitalise the first letter.
        const { email } = parsed.data;
        const user =
          (await prisma.user.findUnique({ where: { email } })) ??
          (await prisma.user.findUnique({
            where: { email: email.toLowerCase() },
          }));
        if (!user) return null;

        // Reject while the account is temporarily locked.
        if (user.lockedUntil && user.lockedUntil > new Date()) return null;

        const valid = await bcrypt.compare(
          parsed.data.password,
          user.passwordHash
        );

        if (!valid) {
          const attempts = user.failedLoginAttempts + 1;
          const lock = attempts >= MAX_ATTEMPTS;
          await prisma.user.update({
            where: { id: user.id },
            data: {
              failedLoginAttempts: lock ? 0 : attempts,
              lockedUntil: lock
                ? new Date(Date.now() + LOCK_MINUTES * 60_000)
                : user.lockedUntil,
            },
          });
          return null;
        }

        // Successful sign-in: clear any failure counters.
        if (user.failedLoginAttempts > 0 || user.lockedUntil) {
          await prisma.user.update({
            where: { id: user.id },
            data: { failedLoginAttempts: 0, lockedUntil: null },
          });
        }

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
      },
    }),
  ],
  callbacks: {
    jwt: async ({ token, user }) => {
      if (user) {
        token.establishmentId = user.establishmentId;
        token.role = user.role;
        token.sectionScope = user.sectionScope;
        token.staffId = user.staffId;
        token.studentId = user.studentId;
        token.guardianId = user.guardianId;
        token.preferredLocale = user.preferredLocale;
        token.credentialVersion = user.credentialVersion;
        return token;
      }

      // Re-check the account on every request: returning null ends the session
      // when the account was deleted or its password changed, and role / link
      // changes apply immediately instead of at the next sign-in.
      if (!token.sub) return null;
      const account = await prisma.user.findUnique({
        where: { id: token.sub },
        select: {
          email: true,
          passwordHash: true,
          establishmentId: true,
          role: true,
          sectionScope: true,
          staffId: true,
          studentId: true,
          guardianId: true,
          preferredLocale: true,
        },
      });
      if (
        !account ||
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
    },
    session: async ({ session, token }) => {
      session.user.id = token.sub!;
      session.user.establishmentId = token.establishmentId;
      session.user.role = token.role;
      session.user.sectionScope = token.sectionScope;
      session.user.staffId = token.staffId;
      session.user.studentId = token.studentId;
      session.user.guardianId = token.guardianId;
      session.user.preferredLocale = token.preferredLocale;
      return session;
    },
  },
});
