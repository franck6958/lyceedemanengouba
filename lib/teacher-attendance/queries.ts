import "server-only";
import { schoolDay, schoolTime, schoolToday } from "@/lib/attendance";
import type { SessionProfile } from "@/lib/auth/session";
import type { Prisma } from "@/lib/generated/prisma/client";
import { addDays, instant } from "@/lib/lesson-book/rules";
import { addMonths } from "@/lib/month";
import { suggestCivility } from "@/lib/civility-suggestion";
import { prisma } from "@/lib/prisma";
import { noticeText } from "./messages";
import { getPlannedLessons, getSettings, type Lesson } from "./planned";
import {
  follows,
  announcedFor,
  EXPLAINABLE,
  isAbsent,
  lessonKey,
  totalsOf,
  type Doubt,
  type Reason,
  type Totals,
} from "./rules";
import type { ExcuseRow, LessonRow } from "./types";
import { toLocale } from "@/i18n/routing";
import { localName } from "@/lib/names";

const iso = (d: Date) => d.toISOString().slice(0, 10);
const nameOf = (s: { firstName: string; lastName: string }) =>
  `${s.lastName} ${s.firstName}`;
const subjectName = (s: { nameFr: string; nameEn: string }, locale: string) =>
  localName(s, locale);

const include = {
  staff: {
    select: { firstName: true, lastName: true, phone: true, civility: true },
  },
  class: { select: { name: true } },
  subject: { select: { nameFr: true, nameEn: true } },
  checkIns: {
    where: { accepted: true, checkedAt: null, doubts: { isEmpty: false } },
    orderBy: { at: "desc" },
    take: 1,
    select: { id: true, doubts: true, distance: true },
  },
} satisfies Prisma.TeacherSessionInclude;
type Session = Prisma.TeacherSessionGetPayload<{ include: typeof include }>;

type Context = {
  profile: SessionProfile;
  locale: string;
  now: Date;
  autoConfirmMinutes: number;
  /** Given when the letter to the teacher is wanted too. */
  school?: string;
};

function rowOfSession(s: Session, c: Context): LessonRow {
  const slot = { ...s, date: iso(s.date) };
  const [check] = s.checkIns;
  return {
    key: lessonKey(slot),
    sessionId: s.id,
    staffId: s.staffId,
    teacher: nameOf(s.staff),
    classId: s.classId,
    className: s.class.name,
    subject: subjectName(s.subject, c.locale),
    room: s.room,
    date: slot.date,
    startTime: s.startTime,
    endTime: s.endTime,
    state: s.status,
    lateMinutes: s.lateMinutes,
    autoAt:
      s.status === "to_confirm" && s.alertedAt
        ? new Date(
            s.alertedAt.getTime() + c.autoConfirmMinutes * 60_000
          ).toISOString()
        : null,
    messageAt: s.messageAt?.toISOString() ?? null,
    dueAt: s.dueAt?.toISOString() ?? null,
    note: s.note,
    check: check
      ? { id: check.id, doubts: check.doubts as Doubt[], distance: check.distance }
      : null,
    own: s.staffId === c.profile.staffId,
    going: goingOn(slot, c.now),
    phone: s.staff.phone,
    letter:
      c.school && s.dueAt && s.status === "awaiting"
        ? noticeText(
            toLocale(c.locale),
            {
              ...slot,
              teacher: nameOf(s.staff),
              civility: s.staff.civility,
              className: s.class.name,
            },
            {
              seen: s.confirmedById !== null,
              due: { day: schoolDay(s.dueAt), time: schoolTime(s.dueAt) },
              school: c.school,
            }
          ).body
        : null,
  };
}

const goingOn = (
  l: { date: string; startTime: string; endTime: string },
  now: Date
) => instant(l.date, l.startTime) <= now && now < instant(l.date, l.endTime);

function rowOfLesson(
  l: Lesson,
  staff: { firstName: string; lastName: string; phone: string | null } | undefined,
  announced: boolean,
  c: Context
): LessonRow {
  return {
    key: lessonKey(l),
    sessionId: null,
    staffId: l.staffId,
    teacher: staff ? nameOf(staff) : "",
    classId: l.classId,
    className: l.className,
    subject: subjectName(l.subject, c.locale),
    room: l.room,
    date: l.date,
    startTime: l.startTime,
    endTime: l.endTime,
    state: announced
      ? "announced"
      : c.now < instant(l.date, l.startTime)
        ? "next"
        : c.now < instant(l.date, l.endTime)
          ? "waiting"
          : "unknown",
    lateMinutes: null,
    autoAt: null,
    messageAt: null,
    dueAt: null,
    note: null,
    check: null,
    own: l.staffId === c.profile.staffId,
    going: goingOn(l, c.now),
    phone: staff?.phone ?? null,
    letter: null,
  };
}

/** The timetable and what is known of it, side by side. */
async function getRows(
  profile: SessionProfile,
  from: string,
  to: string,
  locale: string,
  now: Date,
  staffId?: string,
  letters = false
): Promise<LessonRow[]> {
  const { establishmentId } = profile;
  const [settings, planned, sessions, announced, staff, school] = await Promise.all([
    getSettings(establishmentId),
    getPlannedLessons(establishmentId, from, to, { staffId }),
    prisma.teacherSession.findMany({
      where: {
        establishmentId,
        date: { gte: new Date(from), lte: new Date(to) },
        ...(staffId ? { staffId } : {}),
      },
      include,
    }),
    prisma.teacherExcuse.findMany({
      where: {
        establishmentId,
        startsAt: { not: null },
        status: { not: "refused" },
        ...(staffId ? { staffId } : {}),
      },
      select: { staffId: true, startsAt: true, endsAt: true },
    }),
    prisma.staff.findMany({
      where: { establishmentId, ...(staffId ? { id: staffId } : {}) },
      select: { id: true, firstName: true, lastName: true, phone: true },
    }),
    letters
      ? prisma.establishment.findUnique({
          where: { id: establishmentId },
          select: { name: true },
        })
      : null,
  ]);
  const context = {
    profile,
    locale,
    now,
    autoConfirmMinutes: settings.autoConfirmMinutes,
    // Nothing is sent to teachers during the trial.
    school: settings.mode === "live" ? school?.name : undefined,
  };
  const known = new Set(
    sessions.map((s) => lessonKey({ ...s, date: iso(s.date) }))
  );
  const staffOf = new Map(staff.map((s) => [s.id, s]));
  return [
    ...sessions.map((s) => rowOfSession(s, context)),
    ...planned
      .filter(
        (l) =>
          !known.has(lessonKey(l)) &&
          // The board shows those followed; a teacher sees their own day.
          (follows(settings, l.staffId) || l.staffId === staffId) &&
          // Nobody was looking then: nothing is missing.
          (settings.mode === "off" || !follows(settings, l.staffId)
            ? now < instant(l.date, l.endTime)
            : instant(l.date, l.startTime) >= settings.since ||
              now < instant(l.date, l.endTime))
      )
      .map((l) =>
        rowOfLesson(
          l,
          staffOf.get(l.staffId),
          announced.some((e) => e.staffId === l.staffId && announcedFor(e, l)),
          context
        )
      ),
  ].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.startTime.localeCompare(b.startTime) ||
      a.className.localeCompare(b.className)
  );
}

/** The day, for the administration and the discipline office. */
export async function getBoard(
  profile: SessionProfile,
  date: string,
  locale: string,
  now = new Date()
) {
  const [rows, changes] = await Promise.all([
    getRows(profile, date, date, locale, now, undefined, true),
    prisma.lessonChange.findMany({
      where: {
        establishmentId: profile.establishmentId,
        OR: [{ date: new Date(date) }, { newDate: new Date(date) }],
      },
      include: {
        class: { select: { name: true } },
        subject: { select: { nameFr: true, nameEn: true } },
        staff: { select: { firstName: true, lastName: true } },
      },
      orderBy: { startTime: "asc" },
    }),
  ]);
  const missing = rows.filter(
    (r) =>
      r.state === "to_confirm" ||
      r.state === "announced" ||
      (r.sessionId !== null && isAbsent(r.state as never))
  );
  return {
    rows,
    /** Teachers absent today, sure or not. */
    absentTeachers: new Set(missing.map((r) => r.staffId)).size,
    /** Classes with nobody in front of them right now. */
    withoutTeacher: new Set(
      missing.filter((r) => r.going).map((r) => r.classId)
    ).size,
    toConfirm: rows.filter((r) => r.state === "to_confirm").length,
    changes: changes.map((c) => ({
      id: c.id,
      className: c.class.name,
      subject: subjectName(c.subject, locale),
      teacher: nameOf(c.staff),
      date: iso(c.date),
      startTime: c.startTime,
      endTime: c.endTime,
      reason: c.reason,
      to: c.newDate && {
        date: iso(c.newDate),
        startTime: c.newStartTime!,
        endTime: c.newEndTime!,
        room: c.newRoom,
      },
    })),
  };
}
export type Board = Awaited<ReturnType<typeof getBoard>>;

const excuseInclude = {
  staff: { select: { firstName: true, lastName: true } },
  sessions: {
    select: {
      id: true,
      status: true,
      date: true,
      startTime: true,
      endTime: true,
      class: { select: { name: true } },
      subject: { select: { nameFr: true, nameEn: true } },
    },
    orderBy: [{ date: "asc" }, { startTime: "asc" }],
  },
} satisfies Prisma.TeacherExcuseInclude;

async function getExcuses(
  profile: SessionProfile,
  where: Prisma.TeacherExcuseWhereInput,
  locale: string,
  take = 200
) {
  const rows = await prisma.teacherExcuse.findMany({
    where: { ...where, establishmentId: profile.establishmentId },
    // The file itself is only read when it is opened.
    omit: { proof: true },
    include: excuseInclude,
    orderBy: { createdAt: "desc" },
    take,
  });
  return rows.map((e): ExcuseRow & { open: boolean } => ({
    id: e.id,
    staffId: e.staffId,
    teacher: nameOf(e.staff),
    announced: e.startsAt !== null,
    startsAt: e.startsAt?.toISOString() ?? null,
    endsAt: e.endsAt?.toISOString() ?? null,
    reason: e.reason as Reason,
    comment: e.comment,
    proofType: e.proofType,
    status: e.status,
    reply: e.reply,
    createdAt: e.createdAt.toISOString(),
    lessons: e.sessions.map((s) => ({
      id: s.id,
      label: `${subjectName(s.subject, locale)} · ${s.class.name}`,
      date: iso(s.date),
      startTime: s.startTime,
      endTime: s.endTime,
    })),
    own: e.staffId === profile.staffId,
    open:
      e.startsAt !== null || e.sessions.some((s) => s.status === "under_review"),
  }));
}

/** Waiting for the administration, oldest first. One whose lessons have since
 *  been corrected needs no answer. */
export async function getPendingExcuses(profile: SessionProfile, locale: string) {
  const all = await getExcuses(profile, { status: "pending" }, locale);
  return all.filter((e) => e.open).reverse();
}
export const getAnsweredExcuses = (profile: SessionProfile, locale: string) =>
  getExcuses(profile, { status: { not: "pending" } }, locale, 20);
export const getOwnExcuses = (profile: SessionProfile, locale: string) =>
  getExcuses(profile, { staffId: profile.staffId ?? "none" }, locale, 50);

/** A teacher's own page. */
export async function getMine(
  profile: SessionProfile & { staffId: string },
  locale: string,
  now = new Date()
) {
  const today = schoolDay(now);
  const [day, past, toExplain, excuses, settings] = await Promise.all([
    getRows(profile, today, today, locale, now, profile.staffId),
    prisma.teacherSession.findMany({
      where: {
        staffId: profile.staffId,
        date: { gte: new Date(addDays(today, -60)) },
      },
      include,
      orderBy: [{ date: "desc" }, { startTime: "desc" }],
    }),
    prisma.teacherSession.findMany({
      where: { staffId: profile.staffId, status: { in: EXPLAINABLE } },
      include,
      orderBy: [{ date: "desc" }, { startTime: "asc" }],
      take: 60,
    }),
    getOwnExcuses(profile, locale),
    getSettings(profile.establishmentId),
  ]);
  const context = {
    profile,
    locale,
    now,
    autoConfirmMinutes: settings.autoConfirmMinutes,
  };
  return {
    now: now.toISOString(),
    mode: follows(settings, profile.staffId) ? settings.mode : ("off" as const),
    today: day,
    past: past.map((s) => rowOfSession(s, context)),
    toExplain: toExplain.map((s) => rowOfSession(s, context)),
    excuses,
  };
}

const monthRange = (month: string) => ({
  from: `${month}-01`,
  to: addDays(`${addMonths(month, 1)}-01`, -1),
});

/** One teacher, one month. */
export async function getHistory(
  profile: SessionProfile,
  staffId: string,
  month: string,
  locale: string,
  now = new Date()
) {
  const staff = await prisma.staff.findFirst({
    where: { id: staffId, establishmentId: profile.establishmentId },
    select: { id: true, firstName: true, lastName: true, position: true, phone: true },
  });
  if (!staff) return null;
  const { from, to } = monthRange(month);
  const [report, rows, excuses] = await Promise.all([
    getReport(profile, month, locale, now, staffId),
    getRows(profile, from, to < schoolToday() ? to : schoolDay(now), locale, now, staffId),
    getExcuses(
      profile,
      {
        staffId,
        createdAt: {
          gte: instant(from, "00:00"),
          lt: instant(addDays(to, 1), "00:00"),
        },
      },
      locale
    ),
  ]);
  return {
    staff: { ...staff, name: nameOf(staff) },
    totals: report.teachers[0] ?? null,
    rows: rows
      .filter((r) => r.sessionId || r.state === "unknown")
      .reverse(),
    excuses,
  };
}

export type ReportTeacher = Totals & { staffId: string; teacher: string };

/** Every teacher over a month, and each absence or lateness behind it. */
export async function getReport(
  profile: SessionProfile,
  month: string,
  locale: string,
  now = new Date(),
  staffId?: string
) {
  const { establishmentId } = profile;
  const { from, to } = monthRange(month);
  const settings = await getSettings(establishmentId);
  const [school, planned, sessions, staff] = await Promise.all([
    prisma.establishment.findUniqueOrThrow({
      where: { id: establishmentId },
      select: { name: true },
    }),
    settings.mode === "off"
      ? []
      : getPlannedLessons(establishmentId, from, to, { staffId }),
    prisma.teacherSession.findMany({
      where: {
        establishmentId,
        date: { gte: new Date(from), lte: new Date(to) },
        ...(staffId ? { staffId } : {}),
      },
      include: {
        ...include,
        excuse: { select: { reason: true } },
      },
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
    }),
    prisma.staff.findMany({
      where: { establishmentId, ...(staffId ? { id: staffId } : {}) },
      select: { id: true, firstName: true, lastName: true },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    }),
  ]);
  const expected = planned.filter(
    (l) =>
      follows(settings, l.staffId) &&
      instant(l.date, l.startTime) >= settings.since
  );
  const flat = sessions.map((s) => ({ ...s, date: iso(s.date) }));
  const teachers = staff.flatMap((s): ReportTeacher[] => {
    const totals = totalsOf(
      expected.filter((l) => l.staffId === s.id),
      flat.filter((x) => x.staffId === s.id),
      now
    );
    return totals.planned > 0
      ? [{ staffId: s.id, teacher: nameOf(s), ...totals }]
      : [];
  });
  return {
    school: school.name,
    month,
    teachers,
    details: flat
      .filter((s) => s.status !== "present" && s.status !== "cancelled")
      .map((s) => ({
        date: s.date,
        startTime: s.startTime,
        endTime: s.endTime,
        teacher: nameOf(s.staff),
        className: s.class.name,
        subject: subjectName(s.subject, locale),
        status: s.status,
        lateMinutes: s.lateMinutes,
        reason: (s.excuse?.reason ?? null) as Reason | null,
      })),
  };
}
export type Report = Awaited<ReturnType<typeof getReport>>;

/** What still has to be done before it can work. */
export async function getReadiness(establishmentId: string) {
  const teachers = await prisma.staff.findMany({
    where: { establishmentId, lessons: { some: { class: { schoolYear: { isCurrent: true } } } } },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      phone: true,
      civility: true,
      userLink: { select: { id: true, _count: { select: { pushSubscriptions: true } } } },
    },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
  });
  const pick = (f: (t: (typeof teachers)[number]) => boolean) =>
    teachers.filter(f).map((t) => ({ id: t.id, name: nameOf(t) }));
  const lessons = await prisma.lesson.findMany({
    where: { establishmentId, class: { schoolYear: { isCurrent: true } } },
    select: { room: true, staffId: true },
  });
  return {
    teachers: teachers.length,
    noPhone: pick((t) => !t.phone),
    noAccount: pick((t) => !t.userLink),
    noCivility: teachers
      .filter((t) => !t.civility)
      .map((t) => ({
        id: t.id,
        name: nameOf(t),
        suggested: suggestCivility(t.firstName),
      })),
    lessonsWithoutTeacher: lessons.filter((l) => !l.staffId).length,
    lessonsWithoutRoom: lessons.filter((l) => !l.room?.trim()).length,
    roomNames: [...new Set(lessons.flatMap((l) => l.room?.trim() || []))],
  };
}

/** The same ones as in the list, without reading them. */
export const getPendingExcuseCount = (establishmentId: string) =>
  prisma.teacherExcuse.count({
    where: {
      establishmentId,
      status: "pending",
      OR: [
        { startsAt: { not: null } },
        { sessions: { some: { status: "under_review" } } },
      ],
    },
  });
