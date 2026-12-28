import type { UserRole } from "@/lib/generated/prisma/client";

export type UserRow = {
  id: string;
  email: string | null;
  role: UserRole;
  section_scope: "FR" | "EN" | null;
  /** Name on the record the account is linked to. */
  linkedName: string | null;
  linkedTo: "staff" | "student" | "guardian" | null;
  /** Chosen by a staff member without a record. */
  displayName: string | null;
  locked: boolean;
  /** Signs in with a code from their phone as well. */
  secondStep: boolean;
  disabled: boolean;
  /** May sign in; an inspector only between two days. */
  active: boolean;
};

export type StaffOption = { id: string; firstName: string; lastName: string };
export type StudentOption = StaffOption & { matricule: string };

export type GuardianOption = {
  id: string;
  firstName: string;
  lastName: string;
  children: string[];
};
