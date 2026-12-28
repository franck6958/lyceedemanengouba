import "server-only";
import type { AppLocale } from "@/i18n/routing";
import { keyedHash } from "@/lib/auth/keyed-hash";
import { schoolDay, schoolTime } from "@/lib/attendance";
import type { SessionProfile } from "@/lib/auth/session";
import type {
  Prisma,
  TeacherSession,
  UserRole,
} from "@/lib/generated/prisma/client";
import { addDays, instant } from "@/lib/lesson-book/rules";
import { prisma } from "@/lib/prisma";
import {
  alertText,
  answerText,
  correctionText,
  noticeText,
  receivedText,
  reminderText,
  unjustifiedText,
  type LessonInfo,
} from "./messages";
import { getForgotten, localeOf, writeSms, writeToUsers } from "./outbox";
import {
  getPlannedLessons,
  getSettings,
  type Lesson,
  type Settings,
} from "./planned";
import { readRoomCode } from "./room-code";
import {
  absenceStatus,
  addOpenHours,
  alertDue,
  announcedFor,
  arrival,
  closedDays,
  DECIDERS,
  EXPLAINABLE,
  FOLLOWERS,
  follows,
  isAbsent,
  lessonKey,
  lessonToCheckIn,
  placeOf,
  sameRoom,
  scanTime,
  type Doubt,
  type Reason,
  type SessionStatus,
} from "./rules";
import type { CheckInAnswer, CheckInLesson, Scan } from "./types";

/*
 * Everything that changes the attendance of teachers. Each function returns,
 * with its answer, the messages to send once it is done: see outbox.ts.
 */

type Tx = Prisma.TransactionClient;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const LONG = { timeout: 20_000 } as const;

const BOARD = "/teacher-attendance";
const MINE = "/teacher-attendance/mine";
const EXCUSES = "/teacher-attendance/excuses";

const readers = (
  tx: Tx,
  establishmentId: string,
  roles: UserRole[],
  /** They are told about it personally. */
  exceptStaffId: string
) =>
  tx.user.findMany({
    where: {
      establishmentId,
      role: { in: roles },
      OR: [{ staffId: null }, { staffId: { not: exceptStaffId } }],
    },
    select: { id: true, preferredLocale: true },
  });

/** A trace of what nobody did: a delay that has passed. */
const systemAudit = (
  tx: Tx,
  establishmentId: string,
  action: string,
  s: { id: string; staffId: string },
  metadata: Record<string, string | number | boolean | null>
) => audit(tx, establishmentId, null, action, s.id, { staffId: s.staffId, ...metadata });

const audit = (
  tx: Tx,
  establishmentId: string,
  actorUserId: string | null,
  action: string,
  entityId: string,
  metadata: Record<string, string | number | boolean | null>,
  entityType = "teacher_session"
) =>
  tx.auditLog.create({
    data: { establishmentId, actorUserId, action, entityType, entityId, metadata },
  });

const sessionInclude = {
  staff: {
    select: {
      firstName: true,
      lastName: true,
      civility: true,
      phone: true,
      userLink: { select: { id: true, preferredLocale: true } },
    },
  },
  class: { select: { name: true } },
  subject: { select: { nameFr: true, nameEn: true } },
  establishment: { select: { name: true } },
} satisfies Prisma.TeacherSessionInclude;
type FullSession = Prisma.TeacherSessionGetPayload<{
  include: typeof sessionInclude;
}>;

const infoOf = (s: FullSession): LessonInfo => ({
  teacher: `${s.staff.lastName} ${s.staff.firstName}`,
  civility: s.staff.civility,
  subject: s.subject,
  className: s.class.name,
  room: s.room,
  date: iso(s.date),
  startTime: s.startTime,
  endTime: s.endTime,
});
const slotOf = (s: TeacherSession) => ({ ...s, date: iso(s.date) });
const dueOf = (d: Date) => ({ day: schoolDay(d), time: schoolTime(d) });

async function getClosedDays(establishmentId: string, from: Date) {
  const holidays = await prisma.holiday.findMany({
    where: { establishmentId, endDate: { gte: new Date(schoolDay(from)) } },
    select: { startDate: true, endDate: true },
  });
  return closedDays(
    holidays.map((h) => ({ start: iso(h.startDate), end: iso(h.endDate) }))
  );
}

/** What each teacher has announced, newest first. */
const getAnnounced = (db: Tx, establishmentId: string, staffId?: string) =>
  db.teacherExcuse.findMany({
    where: {
      establishmentId,
      ...(staffId ? { staffId } : {}),
      startsAt: { not: null },
      status: { not: "refused" },
    },
    select: { id: true, staffId: true, startsAt: true, endsAt: true, status: true },
    orderBy: { createdAt: "desc" },
  });
const announcedIn = (
  list: Awaited<ReturnType<typeof getAnnounced>>,
  l: { staffId: string; date: string; startTime: string }
) => {
  const all = list.filter((e) => e.staffId === l.staffId && announcedFor(e, l));
  return all.find((e) => e.status === "accepted") ?? all[0] ?? null;
};

/** The roll call and this say the same: the lesson book reads both. */
const alignRollCall = (tx: Tx, s: TeacherSession, teacherAbsent: boolean) =>
  tx.lessonRollCall.updateMany({
    where: {
      classId: s.classId,
      date: s.date,
      startTime: { gte: s.startTime, lt: s.endTime },
      teacherId: s.staffId,
      teacherAbsent: !teacherAbsent,
    },
    data: { teacherAbsent },
  });

/** Tells the school that nobody checked in. */
const writeAlert = async (tx: Tx, s: FullSession, roles: UserRole[], now: Date) =>
  writeToUsers(tx, {
    establishmentId: s.establishmentId,
    event: "teacher_absence_alert",
    users: await readers(tx, s.establishmentId, roles, s.staffId),
    href: `${BOARD}?date=${iso(s.date)}`,
    sessionId: s.id,
    text: (locale) =>
      alertText(locale, infoOf(s), { announced: s.status === "under_review" }),
    now,
  });

/**
 * Writes to the teacher in the name of the administration, and starts the
 * delays. Nothing in the trial period.
 */
async function writeNotice(
  tx: Tx,
  settings: Settings,
  s: FullSession,
  p: { seen: boolean; isClosed: (day: string) => boolean; now: Date }
): Promise<string[]> {
  if (settings.mode !== "live") return [];
  const dueAt = addOpenHours(p.now, settings.justifyHours, p.isClosed);
  await tx.teacherSession.update({
    where: { id: s.id },
    data: {
      messageAt: p.now,
      remindedAt: null,
      dueAt,
      remindAt: addOpenHours(p.now, settings.reminderHours, p.isClosed),
    },
  });
  const user = s.staff.userLink;
  const text = (locale: AppLocale) =>
    noticeText(locale, infoOf(s), {
      seen: p.seen,
      due: dueOf(dueAt),
      school: s.establishment.name,
    });
  const ids = await writeToUsers(tx, {
    establishmentId: s.establishmentId,
    event: "teacher_absence_notice",
    users: user ? [user] : [],
    href: MINE,
    sessionId: s.id,
    text,
    now: p.now,
  });
  if (!s.staff.phone) return ids;
  // One text a day: the lessons that follow are in the application. Without an
  // account, there is nothing but the texts.
  const already = user
    ? await tx.notification.count({
        where: {
          channel: "sms",
          event: "teacher_absence_notice",
          session: { staffId: s.staffId, date: s.date },
        },
      })
    : 0;
  if (already > 0) return ids;
  return [
    ...ids,
    ...(await writeSms(tx, {
      establishmentId: s.establishmentId,
      event: "teacher_absence_notice",
      phone: s.staff.phone,
      sessionId: s.id,
      text: text(localeOf(user)),
      now: p.now,
    })),
  ];
}

/** Tells those who had been told of an absence that it no longer stands. */
async function writeCorrection(
  tx: Tx,
  s: FullSession,
  c: {
    status: "present" | "late" | "cancelled";
    lateMinutes: number | null;
    byCheckIn: boolean;
  },
  now: Date,
  /** The one who corrects knows it already. */
  byUserId: string | null
): Promise<string[]> {
  const ids: string[] = [];
  const common = {
    establishmentId: s.establishmentId,
    event: "teacher_absence_update" as const,
    sessionId: s.id,
    now,
  };
  const school = s.establishment.name;
  if (s.alertedAt) {
    const users = await readers(tx, s.establishmentId, FOLLOWERS, s.staffId);
    ids.push(
      ...(await writeToUsers(tx, {
        ...common,
        users: users.filter((u) => u.id !== byUserId),
        href: `${BOARD}?date=${iso(s.date)}`,
        text: (locale) =>
          correctionText(locale, infoOf(s), c, { toTeacher: false, school }),
      }))
    );
  }
  if (s.messageAt) {
    const user = s.staff.userLink;
    const text = (locale: AppLocale) =>
      correctionText(locale, infoOf(s), c, { toTeacher: true, school });
    ids.push(
      ...(await writeToUsers(tx, {
        ...common,
        users: user ? [user] : [],
        href: MINE,
        text,
      }))
    );
    const texted = await tx.notification.count({
      where: { sessionId: s.id, channel: "sms", event: "teacher_absence_notice" },
    });
    if (texted > 0 && s.staff.phone) {
      ids.push(
        ...(await writeSms(tx, {
          ...common,
          phone: s.staff.phone,
          text: text(localeOf(user)),
        }))
      );
    }
  }
  return ids;
}

const rowOf = (l: Lesson, establishmentId: string) => ({
  establishmentId,
  staffId: l.staffId,
  classId: l.classId,
  subjectId: l.subjectId,
  room: l.room,
  date: new Date(l.date),
  startTime: l.startTime,
  endTime: l.endTime,
});

/** Nobody else changes the attendance of this teacher meanwhile. */
const lockTeacher = (tx: Tx, staffId: string) =>
  tx.$queryRaw`SELECT "id" FROM "Staff" WHERE "id" = ${staffId} FOR UPDATE`;

// --- What time does ----------------------------------------------------------

/** Days looked back at, if nothing has run for a while. */
const LOOK_BACK = 3;
const EVERY_MS = 45_000;

/**
 * Called every minute, or as often as somebody has the application open. Finds
 * the lessons without a check-in, then what each delay brings. Running it
 * twice does nothing more.
 */
export async function runDue(
  establishmentId: string,
  now = new Date(),
  { force = false } = {}
): Promise<string[]> {
  const settings = await getSettings(establishmentId);
  if (settings.mode === "off") return [];
  // Nobody is written to at night, even if a delay ends then.
  const hour = Number(schoolTime(now).slice(0, 2));
  if (hour < 6 || hour >= 21) return [];
  const { count } = await prisma.teacherAttendanceSettings.updateMany({
    where: {
      establishmentId,
      ...(force
        ? {}
        : {
            OR: [
              { lastRunAt: null },
              { lastRunAt: { lt: new Date(now.getTime() - EVERY_MS) } },
            ],
          }),
    },
    data: { lastRunAt: now },
  });
  if (count === 0) return [];

  const isClosed = await getClosedDays(establishmentId, now);
  const ids = await getForgotten(establishmentId, now);
  ids.push(...(await findMissing(settings, now)));
  ids.push(...(await confirmByDelay(settings, isClosed, now)));
  ids.push(...(await remind(settings, now)));
  ids.push(...(await closeOverdue(settings, now)));
  return ids;
}

async function findMissing(settings: Settings, now: Date): Promise<string[]> {
  const { establishmentId } = settings;
  const today = schoolDay(now);
  const back = addDays(today, -LOOK_BACK);
  const since = schoolDay(settings.since);
  const from = since > back ? since : back;
  const planned = (await getPlannedLessons(establishmentId, from, today)).filter(
    (l) =>
      follows(settings, l.staffId) &&
      instant(l.date, l.startTime) >= settings.since &&
      alertDue(l, settings.alertMinutes, now)
  );
  if (planned.length === 0) return [];
  const [known, announced] = await Promise.all([
    prisma.teacherSession.findMany({
      where: {
        establishmentId,
        date: { gte: new Date(from), lte: new Date(today) },
      },
      select: { staffId: true, classId: true, date: true, startTime: true },
    }),
    getAnnounced(prisma, establishmentId),
  ]);
  const seen = new Set(known.map((s) => lessonKey({ ...s, date: iso(s.date) })));
  const missing = planned.filter((l) => !seen.has(lessonKey(l)));
  if (missing.length === 0) return [];

  return prisma.$transaction(async (tx) => {
    const created = await tx.teacherSession.createManyAndReturn({
      data: missing.map((l) => {
        const excuse = announcedIn(announced, l);
        const status = excuse ? absenceStatus(excuse) : ("to_confirm" as const);
        return {
          ...rowOf(l, establishmentId),
          status,
          excuseId: excuse?.id,
          alertedAt: now,
          confirmedAt: excuse ? now : null,
        };
      }),
      // Checked in at this very moment.
      skipDuplicates: true,
      select: { id: true },
    });
    const sessions = await tx.teacherSession.findMany({
      where: { id: { in: created.map((c) => c.id) } },
      include: sessionInclude,
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
    });
    const ids: string[] = [];
    for (const s of sessions) {
      await systemAudit(tx, establishmentId, "missing", s, { status: s.status });
      // An absence they have themselves allowed is no news.
      if (s.status !== "justified") {
        ids.push(...(await writeAlert(tx, s, FOLLOWERS, now)));
      }
    }
    return ids;
  }, LONG);
}

async function confirmByDelay(
  settings: Settings,
  isClosed: (day: string) => boolean,
  now: Date
): Promise<string[]> {
  const waiting = {
    establishmentId: settings.establishmentId,
    status: "to_confirm" as const,
    alertedAt: {
      lte: new Date(now.getTime() - settings.autoConfirmMinutes * 60_000),
    },
  };
  const due = await prisma.teacherSession.findMany({
    where: waiting,
    select: { id: true, staffId: true },
    orderBy: [{ date: "asc" }, { startTime: "asc" }],
  });
  const ids: string[] = [];
  for (const { id, staffId } of due) {
    ids.push(
      ...(await prisma.$transaction(async (tx) => {
        await lockTeacher(tx, staffId);
        const { count } = await tx.teacherSession.updateMany({
          where: { ...waiting, id },
          data: { status: "awaiting", confirmedAt: now, confirmedById: null },
        });
        if (count === 0) return [];
        const s = await tx.teacherSession.findUniqueOrThrow({
          where: { id },
          include: sessionInclude,
        });
        await alignRollCall(tx, s, true);
        await systemAudit(tx, s.establishmentId, "confirm_by_delay", s, {
          from: "to_confirm",
          to: "awaiting",
        });
        return writeNotice(tx, settings, s, { seen: false, isClosed, now });
      }, LONG))
    );
  }
  return ids;
}

async function remind(settings: Settings, now: Date): Promise<string[]> {
  if (settings.mode !== "live") return [];
  const waiting = {
    establishmentId: settings.establishmentId,
    status: "awaiting" as const,
    remindedAt: null,
    remindAt: { lte: now },
    dueAt: { gt: now },
  };
  const due = await prisma.teacherSession.findMany({
    where: waiting,
    select: { id: true },
  });
  const ids: string[] = [];
  for (const { id } of due) {
    ids.push(
      ...(await prisma.$transaction(async (tx) => {
        const { count } = await tx.teacherSession.updateMany({
          where: { ...waiting, id },
          data: { remindedAt: now },
        });
        if (count === 0) return [];
        const s = await tx.teacherSession.findUniqueOrThrow({
          where: { id },
          include: sessionInclude,
        });
        await systemAudit(tx, s.establishmentId, "remind", s, {});
        const user = s.staff.userLink;
        const common = {
          establishmentId: s.establishmentId,
          event: "teacher_absence_reminder" as const,
          sessionId: s.id,
          now,
        };
        const text = (locale: AppLocale) =>
          reminderText(locale, infoOf(s), {
            due: dueOf(s.dueAt!),
            school: s.establishment.name,
          });
        const written = await writeToUsers(tx, {
          ...common,
          users: user ? [user] : [],
          href: MINE,
          text,
        });
        const already = user
          ? await tx.notification.count({
              where: {
                channel: "sms",
                event: "teacher_absence_reminder",
                session: { staffId: s.staffId, date: s.date },
              },
            })
          : 0;
        return s.staff.phone && already === 0
          ? [
              ...written,
              ...(await writeSms(tx, {
                ...common,
                phone: s.staff.phone,
                text: text(localeOf(user)),
              })),
            ]
          : written;
      }, LONG))
    );
  }
  return ids;
}

async function closeOverdue(settings: Settings, now: Date): Promise<string[]> {
  const waiting = {
    establishmentId: settings.establishmentId,
    status: "awaiting" as const,
    dueAt: { lte: now },
  };
  const due = await prisma.teacherSession.findMany({
    where: waiting,
    select: { id: true },
  });
  const ids: string[] = [];
  for (const { id } of due) {
    ids.push(
      ...(await prisma.$transaction(async (tx) => {
        const { count } = await tx.teacherSession.updateMany({
          where: { ...waiting, id },
          data: { status: "unjustified" },
        });
        if (count === 0) return [];
        const s = await tx.teacherSession.findUniqueOrThrow({
          where: { id },
          include: sessionInclude,
        });
        await systemAudit(tx, s.establishmentId, "deadline_passed", s, {
          from: "awaiting",
          to: "unjustified",
        });
        const common = {
          establishmentId: s.establishmentId,
          event: "teacher_absence_update" as const,
          sessionId: s.id,
          now,
        };
        const user = s.staff.userLink;
        return [
          ...(await writeToUsers(tx, {
            ...common,
            users: await readers(tx, s.establishmentId, DECIDERS, s.staffId),
            href: `/teacher-attendance/staff/${s.staffId}`,
            text: (locale) =>
              unjustifiedText(locale, infoOf(s), { toTeacher: false }),
          })),
          ...(await writeToUsers(tx, {
            ...common,
            users: user ? [user] : [],
            href: MINE,
            text: (locale) =>
              unjustifiedText(locale, infoOf(s), { toTeacher: true }),
          })),
        ];
      }, LONG))
    );
  }
  return ids;
}

// --- Checking in -------------------------------------------------------------

type Result<T> = { answer: T; messages: string[] };

const lessonView = (l: {
  classId: string;
  date: string | Date;
  subject: { nameFr: string; nameEn: string };
  className: string;
  room: string | null;
  startTime: string;
  endTime: string;
}): CheckInLesson => ({
  classId: l.classId,
  date: typeof l.date === "string" ? l.date : l.date.toISOString().slice(0, 10),
  subject: { nameFr: l.subject.nameFr, nameEn: l.subject.nameEn },
  className: l.className,
  room: l.room,
  startTime: l.startTime,
  endTime: l.endTime,
});

/** A teacher scans the code of the room. */
export async function checkIn(
  profile: SessionProfile,
  scan: Scan,
  now = new Date()
): Promise<Result<CheckInAnswer>> {
  const only = (answer: CheckInAnswer) => ({ answer, messages: [] });
  const { establishmentId, staffId } = profile;
  if (!staffId) return only({ status: "no_staff" });
  const settings = await getSettings(establishmentId);
  if (settings.mode === "off" || !follows(settings, staffId)) {
    return only({ status: "off" });
  }

  const code = readRoomCode(scan.code);
  const room = code
    ? await prisma.room.findFirst({ where: { id: code.roomId, establishmentId } })
    : null;
  if (!room || !code!.isFor(room.codeVersion)) {
    return only({ status: "unknown_code" });
  }
  const time = scanTime(new Date(scan.scannedAt), new Date(scan.sentAt), now);
  if (time.tooOld) return only({ status: "too_old" });
  const place = placeOf(
    settings.latitude !== null && settings.longitude !== null
      ? {
          latitude: settings.latitude,
          longitude: settings.longitude,
          radius: settings.radius,
        }
      : null,
    scan.position
  );
  const day = schoolDay(time.at);
  const planned = await getPlannedLessons(establishmentId, day, day, { staffId });

  return prisma.$transaction(async (tx) => {
    await lockTeacher(tx, staffId);
    const sessions = await tx.teacherSession.findMany({
      where: { staffId, date: new Date(day) },
      include: sessionInclude,
    });
    // The same scan sent again: the first answer got lost on the way.
    const twice = await tx.teacherCheckIn.findUnique({ where: { id: scan.id } });
    if (twice) {
      const s = sessions.find((x) => x.id === twice.sessionId);
      if (twice.staffId !== staffId || !s) {
        return only(
          twice.accepted ? { status: "no_lesson", next: null } : { status: "far", distance: twice.distance ?? undefined }
        );
      }
      return only({
        status: "already",
        lesson: lessonView({ ...s, className: s.class.name }),
        time: schoolTime(twice.at),
        lateMinutes: s.lateMinutes,
        doubtful: false,
      });
    }

    const keyHash = keyedHash("teacher-device", scan.device);
    const devices = await tx.teacherDevice.findMany({ where: { staffId } });
    const device =
      devices.find((d) => d.keyHash === keyHash) ??
      (await tx.teacherDevice.create({
        data: { staffId, keyHash, trustedAt: devices.length === 0 ? now : null },
      }));
    const record = {
      id: scan.id,
      staffId,
      roomId: room.id,
      at: time.at,
      receivedAt: now,
      offline: time.offline,
      distance: place.distance,
      accuracy: scan.position ? Math.round(scan.position.accuracy) : null,
      deviceId: device.id,
    };
    if (place.verdict === "far") {
      await tx.teacherCheckIn.create({ data: { ...record, accepted: false } });
      await audit(tx, establishmentId, profile.id, "check_in_refused", scan.id, {
        distance: place.distance,
        room: room.name,
      }, "teacher_check_in");
      return only({ status: "far", distance: place.distance ?? undefined });
    }

    const sessionOf = new Map(
      sessions.map((s) => [lessonKey(slotOf(s)), s] as const)
    );
    const found = lessonToCheckIn(planned, {
      at: time.at,
      earlyMinutes: settings.earlyMinutes,
      room: room.name,
      isDone: (l) => {
        const s = sessionOf.get(lessonKey(l));
        return s?.status === "present" || s?.status === "late";
      },
    });
    if (!found) {
      const next = planned.find((l) => instant(l.date, l.startTime) > time.at);
      return only({ status: "no_lesson", next: next ? lessonView(next) : null });
    }
    const { lesson } = found;
    const before = sessionOf.get(lessonKey(lesson));
    if (found.done) {
      const first = await tx.teacherCheckIn.findFirst({
        where: { sessionId: before!.id, accepted: true },
        orderBy: { at: "asc" },
      });
      // Scanned earlier than what was recorded: kept offline meanwhile, or the
      // discipline office had noted a lateness. The scan says more.
      const better = arrival(lesson, time.at, settings.lateMinutes);
      const improves =
        before!.status === "late" &&
        (better.status === "present" ||
          (better.lateMinutes ?? 0) < (before!.lateMinutes ?? 0));
      if (!improves) {
        return only({
          status: "already",
          lesson: lessonView(lesson),
          time: schoolTime(first?.at ?? before!.createdAt),
          lateMinutes: before!.lateMinutes,
          doubtful: false,
        });
      }
    }

    const shared = await tx.teacherCheckIn.count({
      where: {
        device: { keyHash },
        staffId: { not: staffId },
        accepted: true,
        at: {
          gte: new Date(time.at.getTime() - 12 * 3_600_000),
          lte: new Date(time.at.getTime() + 12 * 3_600_000),
        },
      },
    });
    const missed = before && !["present", "late"].includes(before.status);
    const doubts = (
      [
        [place.verdict === "no_position", "no_position"],
        [place.verdict === "imprecise", "imprecise"],
        [lesson.room && !sameRoom(lesson.room, room.name), "other_room"],
        [!device.trustedAt, "new_device"],
        [shared > 0, "shared_device"],
        [time.wrongClock, "clock"],
        [missed && time.offline, "late_sync"],
        [before?.confirmedById, "after_confirmation"],
      ] as [unknown, Doubt][]
    ).flatMap(([is, doubt]) => (is ? [doubt] : []));

    const came = arrival(lesson, time.at, settings.lateMinutes);
    const data = { ...came, remindAt: null, dueAt: null };
    const session = before
      ? await tx.teacherSession.update({
          where: { id: before.id },
          data,
          include: sessionInclude,
        })
      : await tx.teacherSession.create({
          data: { ...rowOf(lesson, establishmentId), ...came },
          include: sessionInclude,
        });
    await tx.teacherCheckIn.create({
      data: { ...record, sessionId: session.id, doubts },
    });
    await alignRollCall(tx, session, false);
    await audit(tx, establishmentId, profile.id, "check_in", session.id, {
      from: before?.status ?? null,
      to: came.status,
      at: time.at.toISOString(),
      offline: time.offline,
      doubts: doubts.join(" "),
    });
    return {
      answer: {
        status: came.status,
        lesson: lessonView(lesson),
        time: schoolTime(time.at),
        lateMinutes: came.lateMinutes,
        doubtful: doubts.length > 0,
      },
      messages:
        missed && before.status !== "cancelled"
          ? await writeCorrection(
              tx,
              session,
              { ...came, byCheckIn: true },
              now,
              null
            )
          : [],
    };
  }, LONG);
}

// --- The discipline office ---------------------------------------------------

export type LessonRef = {
  staffId: string;
  classId: string;
  date: string;
  startTime: string;
};
export type Decision = {
  to: "absent" | "present" | "late" | "cancelled";
  lateMinutes?: number;
  note?: string;
};
export type DecideError =
  | "forbidden"
  | "own"
  | "off"
  | "not_found"
  | "too_early"
  | "note_required"
  | "settled"
  | "changed";
type Outcome<E extends string = DecideError> = { ok: true } | { error: E };

/** Someone went to see: the absence is confirmed, or corrected. */
export async function decide(
  profile: SessionProfile,
  ref: LessonRef,
  decision: Decision,
  now = new Date()
): Promise<Result<Outcome>> {
  const no = (error: DecideError) => ({ answer: { error }, messages: [] });
  if (!FOLLOWERS.includes(profile.role)) return no("forbidden");
  if (profile.staffId === ref.staffId) return no("own");
  const { establishmentId } = profile;
  const settings = await getSettings(establishmentId);
  if (settings.mode === "off" || !follows(settings, ref.staffId)) return no("off");
  const note = decision.note?.trim() || null;
  if (decision.to === "cancelled" && !note) return no("note_required");

  const [planned, isClosed] = await Promise.all([
    getPlannedLessons(establishmentId, ref.date, ref.date, {
      staffId: ref.staffId,
    }),
    getClosedDays(establishmentId, now),
  ]);
  const lesson = planned.find((l) => lessonKey(l) === lessonKey(ref));

  return prisma.$transaction(async (tx) => {
    await lockTeacher(tx, ref.staffId);
    const before = await tx.teacherSession.findFirst({
      where: {
        establishmentId,
        staffId: ref.staffId,
        classId: ref.classId,
        date: new Date(ref.date),
        startTime: ref.startTime,
      },
      include: sessionInclude,
    });
    if (!before && !lesson) return no("not_found");
    const opens =
      instant(ref.date, ref.startTime).getTime() - settings.earlyMinutes * 60_000;
    if (now.getTime() < opens) return no("too_early");
    // Once an explanation is being examined or answered, only those who
    // answer it change the lesson.
    if (
      before &&
      ["under_review", "justified", "unjustified"].includes(before.status) &&
      !DECIDERS.includes(profile.role)
    ) {
      return no("settled");
    }

    const messages: string[] = [];
    const from = before?.status ?? null;
    let session: FullSession;
    if (decision.to === "absent") {
      if (before && isAbsent(before.status)) return no("changed");
      const excuse = announcedIn(
        await getAnnounced(tx, establishmentId, ref.staffId),
        ref
      );
      const data = {
        status: absenceStatus(excuse),
        excuseId: excuse?.id ?? null,
        lateMinutes: null,
        confirmedAt: now,
        confirmedById: profile.id,
        note,
      };
      session = before
        ? await tx.teacherSession.update({
            where: { id: before.id },
            data: { ...data, alertedAt: before.alertedAt ?? now },
            include: sessionInclude,
          })
        : await tx.teacherSession.create({
            data: { ...rowOf(lesson!, establishmentId), ...data, alertedAt: now },
            include: sessionInclude,
          });
      // Seen before the delay: the administration does not know yet.
      if (!before?.alertedAt && session.status !== "justified") {
        messages.push(...(await writeAlert(tx, session, DECIDERS, now)));
      }
      if (session.status === "awaiting") {
        messages.push(
          ...(await writeNotice(tx, settings, session, {
            seen: true,
            isClosed,
            now,
          }))
        );
      }
      await tx.teacherCheckIn.updateMany({
        where: { sessionId: session.id, checkedAt: null },
        data: { checkedAt: now },
      });
    } else {
      const lateMinutes =
        decision.to === "late" ? Math.max(1, decision.lateMinutes ?? 0) : null;
      const data = {
        status: decision.to,
        lateMinutes,
        remindAt: null,
        dueAt: null,
        note,
      };
      session = before
        ? await tx.teacherSession.update({
            where: { id: before.id },
            data,
            include: sessionInclude,
          })
        : await tx.teacherSession.create({
            data: { ...rowOf(lesson!, establishmentId), ...data },
            include: sessionInclude,
          });
      // Noted for a teacher who could not scan the code.
      if (decision.to !== "cancelled") {
        await tx.teacherCheckIn.create({
          data: {
            id: crypto.randomUUID(),
            staffId: ref.staffId,
            sessionId: session.id,
            at: now,
            receivedAt: now,
            byUserId: profile.id,
            checkedAt: now,
          },
        });
      }
      if (from && (from === "to_confirm" || isAbsent(from))) {
        messages.push(
          ...(await writeCorrection(
            tx,
            session,
            { status: decision.to, lateMinutes, byCheckIn: false },
            now,
            profile.id
          ))
        );
      }
    }
    await alignRollCall(tx, session, isAbsent(session.status));
    await audit(tx, establishmentId, profile.id, "decide", session.id, {
      staffId: ref.staffId,
      from,
      to: session.status,
      note,
    });
    return { answer: { ok: true as const }, messages };
  }, LONG);
}

/** A doubtful check-in was looked at, and is right. */
export async function approveCheckIn(
  profile: SessionProfile,
  id: string,
  now = new Date()
): Promise<Outcome<"forbidden" | "own" | "not_found">> {
  if (!FOLLOWERS.includes(profile.role)) return { error: "forbidden" };
  const found = await prisma.teacherCheckIn.findFirst({
    where: { id, staff: { establishmentId: profile.establishmentId } },
  });
  if (!found) return { error: "not_found" };
  if (found.staffId === profile.staffId) return { error: "own" };
  await prisma.$transaction(async (tx) => {
    await tx.teacherCheckIn.update({ where: { id }, data: { checkedAt: now } });
    if (found.deviceId && found.doubts.includes("new_device")) {
      await tx.teacherDevice.updateMany({
        where: { id: found.deviceId, trustedAt: null },
        data: { trustedAt: now },
      });
    }
    await audit(tx, profile.establishmentId, profile.id, "approve", id, {
      doubts: found.doubts.join(" "),
    }, "teacher_check_in");
  });
  return { ok: true };
}

/**
 * The roll call says the teacher is not there. From the discipline office it
 * is a confirmation; from a colleague, only a report to be confirmed.
 */
export async function reportFromRollCall(
  profile: SessionProfile,
  ref: LessonRef,
  now = new Date()
): Promise<string[]> {
  if (profile.staffId === ref.staffId) return [];
  if (FOLLOWERS.includes(profile.role)) {
    return (await decide(profile, ref, { to: "absent" }, now)).messages;
  }
  const { establishmentId } = profile;
  const settings = await getSettings(establishmentId);
  if (settings.mode === "off" || !follows(settings, ref.staffId)) return [];
  if (instant(ref.date, ref.startTime) < settings.since) return [];
  const planned = await getPlannedLessons(establishmentId, ref.date, ref.date, {
    staffId: ref.staffId,
  });
  const lesson = planned.find((l) => lessonKey(l) === lessonKey(ref));
  if (!lesson || now < instant(ref.date, ref.startTime)) return [];
  return prisma.$transaction(async (tx) => {
    await lockTeacher(tx, ref.staffId);
    const before = await tx.teacherSession.findFirst({
      where: { ...ref, date: new Date(ref.date) },
    });
    // Someone, or a scan, has already said more.
    if (before) return [];
    const excuse = announcedIn(
      await getAnnounced(tx, establishmentId, ref.staffId),
      ref
    );
    const s = await tx.teacherSession.create({
      data: {
        ...rowOf(lesson, establishmentId),
        status: excuse ? absenceStatus(excuse) : "to_confirm",
        excuseId: excuse?.id,
        alertedAt: now,
        confirmedAt: excuse ? now : null,
      },
      include: sessionInclude,
    });
    await audit(tx, establishmentId, profile.id, "report", s.id, {
      staffId: s.staffId,
      to: s.status,
    });
    return s.status === "justified" ? [] : writeAlert(tx, s, FOLLOWERS, now);
  }, LONG);
}

// --- Explanations ------------------------------------------------------------

export type Proof = { data: Uint8Array<ArrayBuffer>; type: string };
type Given = { reason: Reason; comment: string | null; proof: Proof | null };

const excuseData = (g: Given) => ({
  reason: g.reason,
  comment: g.comment,
  proof: g.proof?.data ?? null,
  proofType: g.proof?.type ?? null,
});

async function tellDeciders(
  tx: Tx,
  e: { id: string; establishmentId: string; staffId: string },
  announced: boolean,
  now: Date
) {
  const [staff, users] = await Promise.all([
    tx.staff.findUniqueOrThrow({
      where: { id: e.staffId },
      select: { firstName: true, lastName: true },
    }),
    readers(tx, e.establishmentId, DECIDERS, e.staffId),
  ]);
  return writeToUsers(tx, {
    establishmentId: e.establishmentId,
    event: "teacher_excuse_received",
    users,
    href: EXCUSES,
    text: (locale) =>
      receivedText(locale, {
        teacher: `${staff.lastName} ${staff.firstName}`,
        announced,
      }),
    now,
  });
}

/** A teacher explains one or several lessons missed. */
export async function explain(
  profile: SessionProfile,
  sessionIds: string[],
  given: Given,
  now = new Date()
): Promise<Result<Outcome<"no_staff" | "proof_required" | "changed">>> {
  const no = (error: "no_staff" | "proof_required" | "changed") => ({
    answer: { error },
    messages: [],
  });
  const { staffId, establishmentId } = profile;
  if (!staffId) return no("no_staff");
  if (!given.proof) return no("proof_required");
  const ids = [...new Set(sessionIds)];
  return prisma.$transaction(async (tx) => {
    await lockTeacher(tx, staffId);
    const open = await tx.teacherSession.count({
      where: { id: { in: ids }, staffId, status: { in: EXPLAINABLE } },
    });
    if (ids.length === 0 || open !== ids.length) return no("changed");
    const excuse = await tx.teacherExcuse.create({
      data: { establishmentId, staffId, ...excuseData(given), createdAt: now },
      select: { id: true, establishmentId: true, staffId: true },
    });
    // The delays stop: it is the administration's turn.
    await tx.teacherSession.updateMany({
      where: { id: { in: ids } },
      data: {
        status: "under_review",
        excuseId: excuse.id,
        remindAt: null,
        dueAt: null,
      },
    });
    await tx.teacherSession.updateMany({
      where: { id: { in: ids }, confirmedAt: null },
      data: { confirmedAt: now, confirmedById: profile.id },
    });
    await audit(tx, establishmentId, profile.id, "create", excuse.id, {
      lessons: ids.length,
    }, "teacher_excuse");
    return {
      answer: { ok: true as const },
      messages: await tellDeciders(tx, excuse, false, now),
    };
  }, LONG);
}

const MAX_LEAVE_DAYS = 200;

/** A teacher says beforehand that they will be absent. */
export async function announce(
  profile: SessionProfile,
  period: { startsAt: Date; endsAt: Date },
  given: Given,
  now = new Date()
): Promise<Result<Outcome<"no_staff" | "period" | "past">>> {
  const no = (error: "no_staff" | "period" | "past") => ({
    answer: { error },
    messages: [],
  });
  const { staffId, establishmentId } = profile;
  if (!staffId) return no("no_staff");
  const length = period.endsAt.getTime() - period.startsAt.getTime();
  if (!(length > 0) || length > MAX_LEAVE_DAYS * 86_400_000) return no("period");
  if (period.startsAt < now) return no("past");
  return prisma.$transaction(async (tx) => {
    const excuse = await tx.teacherExcuse.create({
      data: {
        establishmentId,
        staffId,
        ...period,
        ...excuseData(given),
        createdAt: now,
      },
      select: { id: true, establishmentId: true, staffId: true },
    });
    await audit(tx, establishmentId, profile.id, "announce", excuse.id, {
      from: period.startsAt.toISOString(),
      to: period.endsAt.toISOString(),
    }, "teacher_excuse");
    return {
      answer: { ok: true as const },
      messages: await tellDeciders(tx, excuse, true, now),
    };
  }, LONG);
}

/** An announced absence is no longer needed, and nothing has come of it yet. */
export async function withdraw(
  profile: SessionProfile,
  id: string
): Promise<Outcome<"changed">> {
  const { count } = await prisma.teacherExcuse.deleteMany({
    where: {
      id,
      staffId: profile.staffId ?? "",
      startsAt: { not: null },
      status: { not: "refused" },
      sessions: { none: {} },
    },
  });
  if (count === 0) return { error: "changed" };
  await audit(prisma, profile.establishmentId, profile.id, "withdraw", id, {}, "teacher_excuse");
  return { ok: true };
}

/** The administration accepts or refuses. */
export async function answer(
  profile: SessionProfile,
  id: string,
  p: { accepted: boolean; reply: string | null },
  now = new Date()
): Promise<Result<Outcome<"forbidden" | "own" | "reply_required" | "changed">>> {
  const no = (error: "forbidden" | "own" | "reply_required" | "changed") => ({
    answer: { error },
    messages: [],
  });
  if (!DECIDERS.includes(profile.role)) return no("forbidden");
  if (!p.accepted && !p.reply) return no("reply_required");
  const { establishmentId } = profile;
  return prisma.$transaction(async (tx) => {
    const found = await tx.teacherExcuse.findFirst({
      where: { id, establishmentId },
      select: { staffId: true },
    });
    if (!found) return no("changed");
    if (found.staffId === profile.staffId) return no("own");
    await lockTeacher(tx, found.staffId);
    const { count } = await tx.teacherExcuse.updateMany({
      where: { id, status: "pending" },
      data: {
        status: p.accepted ? "accepted" : "refused",
        reply: p.reply,
        answeredById: profile.id,
        answeredAt: now,
      },
    });
    if (count === 0) return no("changed");
    // A lesson corrected to "present" meanwhile stays so.
    const status: SessionStatus = p.accepted ? "justified" : "unjustified";
    await tx.teacherSession.updateMany({
      where: { excuseId: id, status: "under_review" },
      data: { status },
    });
    const excuse = await tx.teacherExcuse.findUniqueOrThrow({
      where: { id },
      select: {
        startsAt: true,
        establishment: { select: { name: true } },
        staff: {
          select: {
            phone: true,
            userLink: { select: { id: true, preferredLocale: true } },
          },
        },
        sessions: { select: { id: true, date: true }, orderBy: { date: "asc" } },
      },
    });
    await audit(tx, establishmentId, profile.id, p.accepted ? "accept" : "refuse", id, {
      staffId: found.staffId,
      lessons: excuse.sessions.length,
    }, "teacher_excuse");
    const user = excuse.staff.userLink;
    const text = (locale: AppLocale) =>
      answerText(locale, {
        accepted: p.accepted,
        announced: excuse.startsAt !== null,
        reply: p.reply,
        date: excuse.startsAt
          ? schoolDay(excuse.startsAt)
          : iso(excuse.sessions[0]?.date ?? now),
        school: excuse.establishment.name,
      });
    const common = {
      establishmentId,
      event: "teacher_excuse_answered" as const,
      now,
    };
    const messages = user
      ? await writeToUsers(tx, { ...common, users: [user], href: MINE, text })
      : excuse.staff.phone
        ? await writeSms(tx, { ...common, phone: excuse.staff.phone, text: text("fr") })
        : [];
    return { answer: { ok: true as const }, messages };
  }, LONG);
}

// --- Lessons cancelled or moved ----------------------------------------------

export type Move = {
  date: string;
  startTime: string;
  endTime: string;
  room: string | null;
};

export async function changeLesson(
  profile: SessionProfile,
  ref: LessonRef,
  p: { move: Move | null; reason: string | null },
  now = new Date()
): Promise<Result<Outcome<"forbidden" | "not_found" | "busy" | "period" | "settled">>> {
  const no = (error: "forbidden" | "not_found" | "busy" | "period" | "settled") => ({
    answer: { error },
    messages: [],
  });
  if (!FOLLOWERS.includes(profile.role)) return no("forbidden");
  const { establishmentId } = profile;
  const planned = await getPlannedLessons(establishmentId, ref.date, ref.date, {
    staffId: ref.staffId,
  });
  const lesson = planned.find((l) => lessonKey(l) === lessonKey(ref));
  if (!lesson) return no("not_found");
  const { move } = p;
  if (move) {
    if (move.startTime >= move.endTime || move.date < schoolDay(now)) {
      return no("period");
    }
    const there = await getPlannedLessons(establishmentId, move.date, move.date);
    const busy = there.some(
      (l) =>
        lessonKey(l) !== lessonKey(lesson) &&
        move.startTime < l.endTime &&
        l.startTime < move.endTime &&
        (l.classId === ref.classId ||
          l.staffId === ref.staffId ||
          (move.room && l.room && sameRoom(l.room, move.room)))
    );
    if (busy) return no("busy");
  }
  return prisma.$transaction(async (tx) => {
    await lockTeacher(tx, ref.staffId);
    const session = await tx.teacherSession.findFirst({
      where: { ...ref, date: new Date(ref.date) },
      include: sessionInclude,
    });
    // Given, or explained: it is too late to say it did not take place.
    if (session && !["to_confirm", "awaiting", "cancelled"].includes(session.status)) {
      return no("settled");
    }
    const to = {
      newDate: move && new Date(move.date),
      newStartTime: move?.startTime ?? null,
      newEndTime: move?.endTime ?? null,
      newRoom: move ? (move.room ?? lesson.room) : null,
    };
    // Moved a second time: what counts is still where it came from.
    const earlier = await tx.lessonChange.findFirst({
      where: {
        establishmentId,
        staffId: ref.staffId,
        classId: ref.classId,
        newDate: new Date(ref.date),
        newStartTime: ref.startTime,
      },
    });
    if (earlier) {
      await tx.lessonChange.update({
        where: { id: earlier.id },
        data: { ...to, reason: p.reason ?? earlier.reason },
      });
    } else {
      await tx.lessonChange.create({
        data: {
          ...rowBase(lesson, establishmentId),
          ...to,
          reason: p.reason,
          createdById: profile.id,
        },
      });
    }
    await audit(tx, establishmentId, profile.id, move ? "move" : "cancel", ref.classId, {
      ...ref,
      to: move ? `${move.date} ${move.startTime}` : null,
    }, "lesson_change");
    if (!session || session.status === "cancelled") {
      return { answer: { ok: true as const }, messages: [] };
    }
    const updated = await tx.teacherSession.update({
      where: { id: session.id },
      data: { status: "cancelled", remindAt: null, dueAt: null, note: p.reason },
      include: sessionInclude,
    });
    await alignRollCall(tx, updated, false);
    return {
      answer: { ok: true as const },
      messages: await writeCorrection(
        tx,
        updated,
        { status: "cancelled", lateMinutes: null, byCheckIn: false },
        now,
        profile.id
      ),
    };
  }, LONG);
}
const rowBase = (l: Lesson, establishmentId: string) => ({
  establishmentId,
  classId: l.classId,
  subjectId: l.subjectId,
  staffId: l.staffId,
  date: new Date(l.date),
  startTime: l.startTime,
  endTime: l.endTime,
});

/** The lesson takes place as on the timetable after all. */
export async function restoreLesson(
  profile: SessionProfile,
  id: string
): Promise<Outcome<"forbidden" | "not_found">> {
  if (!FOLLOWERS.includes(profile.role)) return { error: "forbidden" };
  const change = await prisma.lessonChange.findFirst({
    where: { id, establishmentId: profile.establishmentId },
  });
  if (!change) return { error: "not_found" };
  await prisma.$transaction(async (tx) => {
    await tx.lessonChange.delete({ where: { id } });
    // Looked at again, as if nothing had been said.
    await tx.teacherSession.deleteMany({
      where: {
        staffId: change.staffId,
        classId: change.classId,
        date: change.date,
        startTime: change.startTime,
        status: "cancelled",
      },
    });
    await audit(tx, profile.establishmentId, profile.id, "restore", id, {
      classId: change.classId,
      date: iso(change.date),
      startTime: change.startTime,
    }, "lesson_change");
  });
  return { ok: true };
}
