import type { NextRequest } from "next/server";
import {
  ADMIN_ROLES,
  INTERNAL_ROLES,
  getSessionProfile,
} from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { visibleClasses, visibleStudents } from "@/lib/student-access";
import {
  SEARCH_MAX_LENGTH,
  SEARCH_MIN_LENGTH,
  type SearchHit,
} from "@/lib/search";

const MAX_PER_KIND = 6;

/** Header search. Each kind is limited to the roles that can open its pages. */
export async function GET(request: NextRequest) {
  const profile = await getSessionProfile();
  if (!profile) return Response.json({ error: "unauthenticated" }, { status: 401 });
  if (!INTERNAL_ROLES.includes(profile.role)) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }

  const q = (request.nextUrl.searchParams.get("q") ?? "")
    .trim()
    .slice(0, SEARCH_MAX_LENGTH);
  const headers = { "Cache-Control": "no-store" };
  if (q.length < SEARCH_MIN_LENGTH) return Response.json([], { headers });

  const { establishmentId } = profile;
  // Every word must match, so "first last" and "last first" both work.
  const words = q
    .split(/\s+/)
    .map((word) => ({ contains: word, mode: "insensitive" as const }));

  const [students, classes, staff] = await Promise.all([
    prisma.student.findMany({
      where: {
        ...visibleStudents(profile),
        AND: words.map((word) => ({
          OR: [{ lastName: word }, { firstName: word }, { matricule: word }],
        })),
      },
      select: { id: true, firstName: true, lastName: true, matricule: true },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      take: MAX_PER_KIND,
    }),
    prisma.class.findMany({
      where: {
        ...visibleClasses(profile),
        schoolYear: { isCurrent: true },
        AND: words.map((word) => ({ OR: [{ name: word }, { level: word }] })),
      },
      select: { id: true, name: true, level: true },
      orderBy: { name: "asc" },
      take: MAX_PER_KIND,
    }),
    ADMIN_ROLES.includes(profile.role)
      ? prisma.staff.findMany({
          where: {
            establishmentId,
            AND: words.map((word) => ({
              OR: [{ lastName: word }, { firstName: word }, { position: word }],
            })),
          },
          select: { id: true, firstName: true, lastName: true, position: true },
          orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
          take: MAX_PER_KIND,
        })
      : [],
  ]);

  const hits: SearchHit[] = [
    ...students.map((s) => ({
      id: s.id,
      kind: "student" as const,
      href: `/students/${s.id}`,
      title: `${s.lastName} ${s.firstName}`,
      detail: s.matricule,
    })),
    ...classes.map((c) => ({
      id: c.id,
      kind: "class" as const,
      href: `/classes/${c.id}`,
      title: c.name,
      detail: c.level,
    })),
    ...staff.map((s) => ({
      id: s.id,
      kind: "staff" as const,
      href: `/staff/${s.id}`,
      title: `${s.lastName} ${s.firstName}`,
      detail: s.position,
    })),
  ];
  return Response.json(hits, { headers });
}
