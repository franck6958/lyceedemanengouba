import "server-only";
import { schoolToday } from "@/lib/attendance";
import type { SessionProfile } from "@/lib/auth/session";
import { mergeLessons } from "@/lib/day-attendance";
import { formatDate } from "@/lib/format";
import type { Prisma } from "@/lib/generated/prisma/client";
import { holidayName, type HolidayPeriod, holidayOn } from "@/lib/holidays";
import { SHARED } from "@/lib/lesson-book";
import {
  type LessonSteps,
  matchingLesson,
  type SessionContent,
  sessionIssue,
  type SessionIssue,
  sessionState,
  type SessionState,
} from "@/lib/lesson-session";
import { prisma } from "@/lib/prisma";
import { nameSelect, userDisplayName } from "@/lib/user-name";

const DAY = 86_400_000;
export const addDays = (date: string, days: number) =>
  new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);

export const isDay = (value: string | undefined): value is string =>
  !!value && /^20\d\d-\d\d-\d\d$/.test(value) && !isNaN(Date.parse(value));

const names = { select: { nameFr: true, nameEn: true } } as const;
const person = { select: { firstName: true, lastName: true } } as const;
const subjectName = (s: { nameFr: string; nameEn: string }, locale: string) =>
  locale === "en" ? s.nameEn : s.nameFr;
const staffName = (s: { firstName: string; lastName: string } | null) =>
  s ? `${s.lastName} ${s.firstName}` : null;

/** Holidays of a period; the other helper only knows those to come. */
async function holidaysBetween(
  establishmentId: string,
  from: string,
  to: string,
  locale: string,
): Promise<HolidayPeriod[]> {
  const rows = await prisma.holiday.findMany({
    where: {
      establishmentId,
      startDate: { lte: new Date(to) },
      endDate: { gte: new Date(from) },
    },
  });
  return rows.map((h) => ({
    id: h.id,
    name: holidayName(h, locale),
    start: formatDate(h.startDate),
    end: formatDate(h.endDate),
  }));
}

/** One line of a teacher's day: a timetable lesson, a session, or both. */
export type AgendaItem = {
  key: string;
  date: string;
  startTime: string | null;
  endTime: string | null;
  classId: string;
  className: string;
  subjectId: string;
  subject: string;
  room: string | null;
  /** "absent": the roll call says that the lesson was not given. */
  state: SessionState | "absent";
  session: {
    id: string;
    title: string | null;
    lesson: string;
    homework: string | null;
    dueDate: string | null;
    /** What the discipline office wrote when sending it back. */
    returned: string | null;
    correcting: boolean;
  } | null;
};

/** The lessons of a teacher over a few days, with what they wrote of each. */
export async function getAgenda(
  profile: SessionProfile & { staffId: string },
  locale: string,
  from: string,
  to: string,
) {
  const { staffId, establishmentId } = profile;
  const dates = { gte: new Date(from), lte: new Date(to) };
  const [establishment, timetable, notes, calls, holidays] = await Promise.all([
    prisma.establishment.findUniqueOrThrow({
      where: { id: establishmentId },
      select: { lessonBookSince: true },
    }),
    prisma.lesson.findMany({
      where: { staffId, class: { schoolYear: { isCurrent: true } } },
      include: {
        subject: names,
        class: {
          select: {
            name: true,
            schoolYear: { select: { startDate: true, endDate: true } },
          },
        },
      },
    }),
    prisma.lessonNote.findMany({
      where: { staffId, establishmentId, date: dates },
      include: {
        subject: names,
        class: { select: { name: true } },
        reviews: { orderBy: { createdAt: "desc" }, take: 1 },
        corrections: { where: { status: "pending" }, select: { id: true } },
      },
      orderBy: { startTime: "asc" },
    }),
    prisma.lessonRollCall.findMany({
      where: { teacherId: staffId, teacherAbsent: true, date: dates },
      select: { classId: true, date: true, startTime: true },
    }),
    holidaysBetween(establishmentId, from, to, locale),
  ]);
  const since = formatDate(establishment.lessonBookSince);
  const now = new Date();
  const absences = new Set(
    calls.map((c) => `${c.classId} ${formatDate(c.date)} ${c.startTime}`),
  );
  const classIds = [...new Set(timetable.map((l) => l.classId))];

  const items: AgendaItem[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const written = notes.filter((n) => formatDate(n.date) === date);
    const weekday = new Date(date).getUTCDay();
    const slots = holidayOn(holidays, date)
      ? []
      : classIds.flatMap((classId) =>
          mergeLessons(
            timetable.filter(
              (l) =>
                l.classId === classId &&
                l.dayOfWeek === weekday &&
                formatDate(l.class.schoolYear.startDate) <= date &&
                date <= formatDate(l.class.schoolYear.endDate),
            ),
          ),
        );
    const free = new Set(slots);
    for (const n of written) {
      const { startTime, endTime } = n;
      const candidates = [...free].filter(
        (s) => s.classId === n.classId && s.subjectId === n.subjectId,
      );
      // Lessons written before sessions had hours take the first one.
      const slot =
        startTime && endTime
          ? matchingLesson({ startTime, endTime }, candidates)
          : candidates[0];
      if (slot) free.delete(slot);
      items.push({
        key: n.id,
        date,
        startTime: startTime ?? slot?.startTime ?? null,
        endTime: endTime ?? slot?.endTime ?? null,
        classId: n.classId,
        className: n.class.name,
        subjectId: n.subjectId,
        subject: subjectName(n.subject, locale),
        room: slot?.room ?? null,
        state: sessionState({
          status: n.status,
          date,
          startTime,
          endTime,
          now,
          since,
        }),
        session: {
          id: n.id,
          title: n.title,
          lesson: n.lesson,
          homework: n.homework,
          dueDate: n.dueDate ? formatDate(n.dueDate) : null,
          returned:
            n.status === "draft" && n.reviews[0]?.decision === "returned"
              ? (n.reviews[0].remark ?? "")
              : null,
          correcting: n.corrections.length > 0,
        },
      });
    }
    for (const s of free) {
      items.push({
        key: `${s.id} ${date}`,
        date,
        startTime: s.startTime,
        endTime: s.endTime,
        classId: s.classId,
        className: s.class.name,
        subjectId: s.subjectId,
        subject: subjectName(s.subject, locale),
        room: s.room,
        state: absences.has(`${s.classId} ${date} ${s.startTime}`)
          ? "absent"
          : sessionState({
              status: null,
              date,
              startTime: s.startTime,
              endTime: s.endTime,
              now,
              since,
            }),
        session: null,
      });
    }
  }
  items.sort((a, b) =>
    `${a.date} ${a.startTime ?? ""}`.localeCompare(
      `${b.date} ${b.startTime ?? ""}`,
    ),
  );
  return { items, holidays };
}

/** Sessions still to sign after the delay, looked for over the last month. */
export async function getLateSessions(
  profile: SessionProfile & { staffId: string },
  locale: string,
) {
  const today = schoolToday();
  const { items } = await getAgenda(
    profile,
    locale,
    addDays(today, -31),
    today,
  );
  return items.filter((i) => i.state === "late");
}

/** The day the class has this subject again, holidays left out. */
export async function getNextLessonDate(
  establishmentId: string,
  classId: string,
  subjectId: string,
  after: string,
) {
  const [lessons, holidays] = await Promise.all([
    prisma.lesson.findMany({
      where: { classId, subjectId, establishmentId },
      select: { dayOfWeek: true },
    }),
    holidaysBetween(establishmentId, after, addDays(after, 60), "fr"),
  ]);
  const days = new Set(lessons.map((l) => l.dayOfWeek));
  for (let i = 1; i <= 60; i++) {
    const date = addDays(after, i);
    if (days.has(new Date(date).getUTCDay()) && !holidayOn(holidays, date))
      return date;
  }
  return null;
}

/** The sequences of each class, in order. */
export async function getSequencesByClass(classIds: string[]) {
  const classes = await prisma.class.findMany({
    where: { id: { in: classIds } },
    select: { id: true, sectionId: true, schoolYearId: true },
  });
  const terms = await prisma.term.findMany({
    where: {
      OR: classes.map((c) => ({
        sectionId: c.sectionId,
        schoolYearId: c.schoolYearId,
      })),
    },
    orderBy: { order: "asc" },
    include: { sequences: { orderBy: { order: "asc" } } },
  });
  return Object.fromEntries(
    classes.map((c) => [
      c.id,
      terms
        .filter(
          (t) =>
            t.sectionId === c.sectionId && t.schoolYearId === c.schoolYearId,
        )
        .flatMap((t) =>
          t.sequences.map((s) => ({ id: s.id, name: `${s.name} · ${t.name}` })),
        ),
    ]),
  );
}

export const contentOf = (n: {
  [K in keyof SessionContent]: K extends "steps"
    ? Prisma.JsonValue
    : K extends "dueDate"
      ? Date | null
      : SessionContent[K];
}): SessionContent => ({
  kind: n.kind,
  title: n.title,
  lesson: n.lesson,
  steps: (n.steps ?? {}) as LessonSteps,
  context: n.context,
  expectedAction: n.expectedAction,
  resources: n.resources,
  materials: n.materials,
  homework: n.homework,
  dueDate: n.dueDate ? formatDate(n.dueDate) : null,
  observations: n.observations,
  remediation: n.remediation,
});

/** A whole session with its history, for those allowed to read it. */
export async function getSession(
  profile: SessionProfile,
  locale: string,
  id: string,
) {
  const n = await prisma.lessonNote.findFirst({
    where: {
      id,
      establishmentId: profile.establishmentId,
      ...(profile.role === "enseignant"
        ? { staffId: profile.staffId ?? "" }
        : SHARED),
    },
    include: {
      class: { select: { name: true } },
      subject: names,
      staff: person,
      sequence: { select: { name: true, term: { select: { name: true } } } },
      visaedBy: { select: nameSelect },
      reviews: {
        orderBy: { createdAt: "desc" },
        include: { reviewer: { select: nameSelect } },
      },
      corrections: {
        orderBy: { createdAt: "desc" },
        include: { decidedBy: { select: nameSelect } },
      },
    },
  });
  if (!n) return null;
  const by = (user: Parameters<typeof userDisplayName>[0] | null) =>
    user ? userDisplayName(user) : null;
  return {
    id: n.id,
    version: n.version,
    status: n.status,
    classId: n.classId,
    className: n.class.name,
    subjectId: n.subjectId,
    subject: subjectName(n.subject, locale),
    staffId: n.staffId,
    teacher: staffName(n.staff),
    date: formatDate(n.date),
    startTime: n.startTime,
    endTime: n.endTime,
    sequenceId: n.sequenceId,
    sequence: n.sequence
      ? `${n.sequence.name} · ${n.sequence.term.name}`
      : null,
    enrolledCount: n.enrolledCount,
    absentCount: n.absentCount,
    signedAt: n.signedAt?.toISOString() ?? null,
    visaedAt: n.visaedAt?.toISOString() ?? null,
    visaedBy: by(n.visaedBy),
    content: contentOf(n),
    reviews: n.reviews.map((r) => ({
      id: r.id,
      decision: r.decision,
      remark: r.remark,
      by: by(r.reviewer),
      at: r.createdAt.toISOString(),
    })),
    corrections: n.corrections.map((c) => ({
      id: c.id,
      status: c.status,
      reason: c.reason,
      reply: c.reply,
      before: c.before as Partial<SessionContent>,
      after: c.after as Partial<SessionContent>,
      by: by(c.decidedBy),
      at: c.createdAt.toISOString(),
    })),
  };
}
export type SessionDetail = NonNullable<Awaited<ReturnType<typeof getSession>>>;

/** What was done the time before, to pick up from there. */
export async function getPreviousSession(
  staffId: string,
  classId: string,
  subjectId: string,
  date: string,
  startTime: string,
) {
  const n = await prisma.lessonNote.findFirst({
    where: {
      staffId,
      classId,
      subjectId,
      OR: [
        { date: { lt: new Date(date) } },
        { date: new Date(date), startTime: { lt: startTime } },
      ],
    },
    orderBy: [{ date: "desc" }, { startTime: "desc" }],
    select: {
      id: true,
      date: true,
      title: true,
      lesson: true,
      homework: true,
      sequenceId: true,
    },
  });
  return n && { ...n, date: formatDate(n.date) };
}

export type VisaFilters = {
  classId?: string;
  subjectId?: string;
  staffId?: string;
  sequenceId?: string;
};

/** How many sessions are read at once; the oldest come first. */
export const VISA_PAGE = 100;

/** Sessions that wait for the discipline office, their own left out. */
const awaitingVisa = (
  profile: SessionProfile,
): Prisma.LessonNoteWhereInput => ({
  establishmentId: profile.establishmentId,
  status: "signed",
  class: { schoolYear: { isCurrent: true } },
  ...(profile.staffId
    ? { OR: [{ staffId: null }, { staffId: { not: profile.staffId } }] }
    : {}),
});

export const countAwaitingVisa = (profile: SessionProfile) =>
  prisma.lessonNote.count({ where: awaitingVisa(profile) });

export type VisaItem = {
  id: string;
  version: number;
  className: string;
  subject: string;
  teacher: string | null;
  date: string;
  hours: string | null;
  title: string | null;
  lesson: string;
  issue: SessionIssue | null;
};

export async function getVisaQueue(
  profile: SessionProfile,
  locale: string,
  filters: VisaFilters,
) {
  const where: Prisma.LessonNoteWhereInput = {
    ...awaitingVisa(profile),
    AND: filters,
  };
  const [total, notes] = await Promise.all([
    prisma.lessonNote.count({ where }),
    prisma.lessonNote.findMany({
      where,
      include: {
        class: { select: { name: true } },
        subject: names,
        staff: person,
      },
      orderBy: [{ date: "asc" }, { startTime: "asc" }, { id: "asc" }],
      take: VISA_PAGE,
    }),
  ]);
  const timetable = await prisma.lesson.findMany({
    where: { classId: { in: [...new Set(notes.map((n) => n.classId))] } },
  });
  const items = notes.map((n): VisaItem => ({
    id: n.id,
    version: n.version,
    className: n.class.name,
    subject: subjectName(n.subject, locale),
    teacher: staffName(n.staff),
    date: formatDate(n.date),
    hours: n.startTime && n.endTime ? `${n.startTime} – ${n.endTime}` : null,
    title: n.title,
    lesson: n.lesson,
    issue: sessionIssue(
      n,
      mergeLessons(
        timetable.filter(
          (l) =>
            l.classId === n.classId &&
            l.subjectId === n.subjectId &&
            l.dayOfWeek === n.date.getUTCDay(),
        ),
      ),
    ),
  }));
  return { total, items };
}

/** What the lists of the visa page may be narrowed to. */
export async function getVisaFilters(profile: SessionProfile, locale: string) {
  const notes = await prisma.lessonNote.findMany({
    where: awaitingVisa(profile),
    distinct: ["classId", "subjectId", "staffId", "sequenceId"],
    select: {
      classId: true,
      subjectId: true,
      staffId: true,
      sequenceId: true,
      class: { select: { name: true } },
      subject: names,
      staff: person,
      sequence: { select: { name: true, term: { select: { name: true } } } },
    },
  });
  const unique = (pairs: [string | null, string | null | undefined][]) =>
    [...new Map(pairs)]
      .flatMap(([id, name]) => (id && name ? [{ id, name }] : []))
      .sort((a, b) => a.name.localeCompare(b.name));
  return {
    classId: unique(notes.map((n) => [n.classId, n.class.name])),
    subjectId: unique(
      notes.map((n) => [n.subjectId, subjectName(n.subject, locale)]),
    ),
    staffId: unique(notes.map((n) => [n.staffId, staffName(n.staff)])),
    sequenceId: unique(
      notes.map((n) => [
        n.sequenceId,
        n.sequence && `${n.sequence.name} · ${n.sequence.term.name}`,
      ]),
    ),
  };
}

/** Changes asked for after the visa, oldest first. */
export async function getPendingCorrections(
  profile: SessionProfile,
  locale: string,
) {
  const rows = await prisma.lessonCorrection.findMany({
    where: {
      status: "pending",
      note: {
        establishmentId: profile.establishmentId,
        ...(profile.staffId
          ? { OR: [{ staffId: null }, { staffId: { not: profile.staffId } }] }
          : {}),
      },
    },
    orderBy: { createdAt: "asc" },
    include: {
      note: {
        select: {
          date: true,
          class: { select: { name: true } },
          subject: names,
          staff: person,
        },
      },
    },
  });
  return rows.map((c) => ({
    id: c.id,
    noteId: c.noteId,
    reason: c.reason,
    at: c.createdAt.toISOString(),
    date: formatDate(c.note.date),
    className: c.note.class.name,
    subject: subjectName(c.note.subject, locale),
    teacher: staffName(c.note.staff),
  }));
}
export type PendingCorrection = Awaited<
  ReturnType<typeof getPendingCorrections>
>[number];
