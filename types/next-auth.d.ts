import type { SectionCode, UserRole } from "@/lib/generated/prisma/client";
import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      establishmentId: string;
      role: UserRole;
      sectionScope: SectionCode | null;
      staffId: string | null;
      studentId: string | null;
      guardianId: string | null;
      preferredLocale: string;
    } & DefaultSession["user"];
  }

  interface User {
    establishmentId: string;
    role: UserRole;
    sectionScope: SectionCode | null;
    staffId: string | null;
    studentId: string | null;
    guardianId: string | null;
    preferredLocale: string;
    credentialVersion: string;
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    establishmentId: string;
    role: UserRole;
    sectionScope: SectionCode | null;
    staffId: string | null;
    studentId: string | null;
    guardianId: string | null;
    preferredLocale: string;
    credentialVersion?: string;
  }
}
