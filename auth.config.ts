import type { JWT } from "@auth/core/jwt";
import type { NextAuthConfig, User } from "next-auth";
import { isIdle, MAX_IDLE } from "@/lib/auth/idle";

/**
 * Session settings without any database access. The proxy uses them as they
 * are: it runs on every click and every prefetch, so it only reads the cookie.
 * auth.ts adds the account check, which every page and action goes through.
 */
export const authConfig = {
  session: { strategy: "jwt", maxAge: MAX_IDLE },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  providers: [],
  callbacks: {
    jwt: async ({ token, user }: { token: JWT; user?: User }) => {
      if (user) {
        token.establishmentId = user.establishmentId;
        token.role = user.role;
        token.sectionScope = user.sectionScope;
        token.staffId = user.staffId;
        token.studentId = user.studentId;
        token.guardianId = user.guardianId;
        token.preferredLocale = user.preferredLocale;
        token.credentialVersion = user.credentialVersion;
      } else if (isIdle(token.role, token.iat)) {
        // Before the proxy renews the cookie, which would hide it.
        return null;
      }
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
} satisfies NextAuthConfig;
