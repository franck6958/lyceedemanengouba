import type { UserRole } from "@/lib/generated/prisma/client";
import { ADMIN_ROLES } from "@/lib/roles";

type Person = { role: UserRole; staffId: string | null };

/** The bursar neither: no school document is theirs. */
const OUTSIDE: UserRole[] = [
  "eleve",
  "parent",
  "inspecteur",
  "intendant",
  "secretariat",
];

/** Who has a signature of their own: teachers and the administration. */
export const canSign = (role: UserRole) => !OUTSIDE.includes(role);

/** Whom the seal can be entrusted to; the administration always has it. */
export const canReceiveSeal = (role: UserRole) =>
  canSign(role) && !ADMIN_ROLES.includes(role);

/** A teacher only seals the documents of the class they are the main teacher
 *  of; the others, those of any class. */
export function mayUseSeal(
  person: Person,
  granted: boolean,
  klass: { mainTeacherId: string | null }
): boolean {
  if (ADMIN_ROLES.includes(person.role)) return true;
  if (!granted || !canReceiveSeal(person.role)) return false;
  return (
    person.role !== "enseignant" ||
    (person.staffId !== null && klass.mainTeacherId === person.staffId)
  );
}
