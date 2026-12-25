import "server-only";
import type { SessionProfile, UserRole } from "@/lib/auth/session";
import { INTERNAL_ROLES } from "@/lib/auth/session";
import { schoolToday } from "@/lib/attendance";
import { formatDate } from "@/lib/format";
import type { Prisma, SchoolEventKind } from "@/lib/generated/prisma/client";
import { audienceClasses } from "@/lib/portal";
import { prisma } from "@/lib/prisma";

/** Who writes in the school calendar. */
export const CALENDAR_ROLES: UserRole[] = [
  "super_admin",
  "direction",
  "censeur",
  "secretariat",
];

export type CalendarEvent = {
  id: string;
  kind: SchoolEventKind;
  title: string;
  /** YYYY-MM-DD, both included. */
  start: string;
  end: string;
  startTime: string | null;
  endTime: string | null;
  room: string | null;
  note: string | null;
  sectionId: string | null;
  sectionCode: "FR" | "EN" | null;
  classId: string | null;
  className: string | null;
};

/** The staff sees everything; families see the exams of their classes only. */
async function visibleTo(
  profile: SessionProfile
): Promise<Prisma.SchoolEventWhereInput> {
  if (INTERNAL_ROLES.includes(profile.role)) {
    return { establishmentId: profile.establishmentId };
  }
  const classes = await audienceClasses(profile);
  return {
    establishmentId: profile.establishmentId,
    kind: "exam",
    OR: [
      { classId: null, sectionId: null },
      { classId: { in: classes.map((c) => c.id) } },
      { classId: null, sectionId: { in: classes.map((c) => c.sectionId) } },
    ],
  };
}

/** Exams and councils between two days, both included. */
export async function getEvents(
  profile: SessionProfile,
  from: string,
  to: string,
  take?: number
): Promise<CalendarEvent[]> {
  const events = await prisma.schoolEvent.findMany({
    where: {
      ...(await visibleTo(profile)),
      startDate: { lte: new Date(to) },
      endDate: { gte: new Date(from) },
    },
    include: {
      class: { select: { name: true } },
      section: { select: { code: true } },
    },
    orderBy: [
      { startDate: "asc" },
      { startTime: { sort: "asc", nulls: "first" } },
      { title: "asc" },
    ],
    take,
  });
  return events.map((e) => ({
    id: e.id,
    kind: e.kind,
    title: e.title,
    start: formatDate(e.startDate),
    end: formatDate(e.endDate),
    startTime: e.startTime,
    endTime: e.endTime,
    room: e.room,
    note: e.note,
    sectionId: e.sectionId,
    sectionCode: e.section?.code ?? null,
    classId: e.classId,
    className: e.class?.name ?? null,
  }));
}

/** What comes in the next days, for the home pages. */
export async function getNextEvents(profile: SessionProfile, days: number) {
  const today = schoolToday();
  const limit = new Date(today);
  limit.setUTCDate(limit.getUTCDate() + days);
  return getEvents(profile, today, formatDate(limit), 4);
}
