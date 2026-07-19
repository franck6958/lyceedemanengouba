import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { loginSchema } from "@/lib/validation/auth";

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

        const user = await prisma.user.findUnique({
          where: { email: parsed.data.email },
        });
        if (!user) return null;

        const valid = await bcrypt.compare(
          parsed.data.password,
          user.passwordHash
        );
        if (!valid) return null;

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
});
