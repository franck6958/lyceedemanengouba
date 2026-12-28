import "server-only";
import { cache } from "react";
import type { SessionProfile } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { INTERNAL_ROLES } from "@/lib/roles";

type Person = { firstName: string; lastName: string };

type NamedUser = {
  email: string | null;
  displayName: string | null;
  staff: Person | null;
  student: Person | null;
  guardian: Person | null;
};

/** Just what the names below need. */
const personName = { select: { firstName: true, lastName: true } } as const;
export const nameSelect = {
  email: true,
  displayName: true,
  staff: personName,
  student: personName,
  guardian: personName,
} as const;

/** "jean.prof@school.cm" → "Jean Prof" */
function nameFromEmail(email: string): string {
  return (
    email
      .split("@")[0]
      .split(/[.\-_+]/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ") || email
  );
}

const personOf = (u: NamedUser) => u.staff ?? u.student ?? u.guardian;

/** Name for others, as in the school's lists: last name first. */
export function userDisplayName(u: NamedUser): string {
  const person = personOf(u);
  if (person) return `${person.lastName} ${person.firstName}`;
  return u.displayName || nameFromEmail(u.email ?? "—");
}

/**
 * The signed-in user's own name. The school's record comes first; a staff
 * account without one can choose its name. Parents and pupils cannot: they
 * could pass for someone else in messages.
 * Cached for the request: the layout and the page both need it.
 */
export const getOwnName = cache(async (profile: SessionProfile) => {
  const user = await prisma.user.findUnique({
    where: { id: profile.id },
    select: nameSelect,
  });
  const person = user && personOf(user);
  const name = person
    ? `${person.firstName} ${person.lastName}`
    : user?.displayName || nameFromEmail(user?.email ?? profile.email ?? "—");
  const words = name.split(/\s+/).filter(Boolean);
  return {
    name,
    initials: (words.length > 1
      ? words[0].charAt(0) + words[1].charAt(0)
      : name.slice(0, 2)
    ).toUpperCase(),
    displayName: user?.displayName ?? "",
    editable: !!user && !person && INTERNAL_ROLES.includes(profile.role),
  };
});
