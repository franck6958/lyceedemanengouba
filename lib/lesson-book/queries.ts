import "server-only";
import { cache } from "react";
import { schoolToday } from "@/lib/attendance";
import type { SessionProfile } from "@/lib/auth/session";
import type { Prisma } from "@/lib/generated/prisma/client";
import { IN_CLASS } from "@/lib/next-year";
import { prisma } from "@/lib/prisma";
import { userDisplayName, nameSelect } from "@/lib/user-name";
import type { SessionValues } from "@/lib/validation/lesson-book";
import { getActor } from "./actor";
import { toValues } from "./content";
import {
  type Actor,
  addDays,
  canRead,
  canReview,
  computeRates,
  covers,
  duration,
  type Occurrence,
  occurrences,
  readsSchool,
  type Slot,
  STEP_KINDS,
  stateOf,
} from "./rules";
import { getMissedLessons, getRoll } from "./roll-call";
import type {
  CorrectionRow,
  Filters,
  FormData,
  FormOptions,
  PlannedRow,
  ProgressLine,
  SessionRow,
  TeacherBook,
  VisaRow,
} from "./types";
import { localName } from "@/lib/names";

const iso = (d: Date) => d.toISOString().slice(0, 10);
const isoOrNull = (d: Date | null) => (d ? iso(d) : null);
const max = (a: string, b: string) => (a > b ? a : b);
const min = (a: string, b: string) => (a < b ? a : b);
const subjectName = (s: { nameFr: string; nameEn: string }, locale: string) =>
  localName(s, locale);
const staffName = (s: { firstName: string; lastName: string } | null) =>
  s ? `${s.lastName} ${s.firstName}` : null;
const lessonTitle = (
  l: { number: number; title: string } | null
): string | null => (l ? `${l.number} · ${l.title}` : null);

export const getSettings = cache(async (establishmentId: string) =>
  prisma.lessonBookSettings.upsert({
    where: { establishmentId },
    create: { establishmentId },
    update: {},
  })
);

const getYear = cache((establishmentId: string) =>
  prisma.schoolYear.findFirst({
    where: { establishmentId, isCurrent: true },
    include: {
      terms: {
        orderBy: { order: "asc" },
        include: { sequences: { orderBy: { order: "asc" } } },
      },
    },
  })
);
type Year = NonNullable<Awaited<ReturnType<typeof getYear>>>;

/** The sequences of a section, in the order of the year. */
const sequencesOf = (year: Year | null, sectionId: string) =>
  (year?.terms ?? [])
    .filter((t) => t.sectionId === sectionId)
    .flatMap((t) => t.sequences)
    .map((s, i) => ({
      id: s.id,
      name: s.name,
      rank: i + 1,
      start: isoOrNull(s.startsOn),
      end: isoOrNull(s.endsOn),
    }));

/** Sessions a person may see in lists: their own, the subjects they lead once
 *  signed, or the whole school's. */
function noteScope(actor: Actor): Prisma.LessonNoteWhereInput {
  if (readsSchool(actor)) return { status: { not: "draft" } };
  return {
    OR: [
      { staffId: actor.staffId ?? "" },
      { subjectId: { in: actor.leads }, status: { not: "draft" } },
    ],
  };
}
const inScope = (actor: Actor, o: { staffId: string | null; subjectId: string }) =>
  readsSchool(actor) ||
  (!!actor.staffId && o.staffId === actor.staffId) ||
  actor.leads.includes(o.subjectId);

const noteInclude = {
  class: { select: { name: true, level: true, sectionId: true } },
  subject: { select: { nameFr: true, nameEn: true } },
  staff: { select: { firstName: true, lastName: true } },
  syllabusLesson: { select: { number: true, title: true } },
  reviews: { orderBy: { createdAt: "desc" }, take: 1 },
} satisfies Prisma.LessonNoteInclude;
type FullNote = Prisma.LessonNoteGetPayload<{ include: typeof noteInclude }>;

type Range = { from: string; to: string };

async function getTimetable(
  profile: SessionProfile,
  range: Range,
  filters: Filters
): Promise<Occurrence[]> {
  const year = await getYear(profile.establishmentId);
  if (!year) return [];
  const from = max(range.from, iso(year.startDate));
  const to = min(range.to, iso(year.endDate));
  if (from > to) return [];
  const where = {
    establishmentId: profile.establishmentId,
    class: { schoolYearId: year.id },
    ...(filters.classId ? { classId: filters.classId } : {}),
    ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
    ...(filters.staffId ? { staffId: filters.staffId } : {}),
  };
  const [current, past, holidays] = await Promise.all([
    prisma.lesson.findMany({ where }),
    prisma.pastLesson.findMany({
      where: { ...where, validTo: { gte: new Date(from) } },
    }),
    prisma.holiday.findMany({
      where: {
        establishmentId: profile.establishmentId,
        startDate: { lte: new Date(to) },
        endDate: { gte: new Date(from) },
      },
    }),
  ]);
  const slots: Slot[] = [
    ...current.map((l) => ({
      ...l,
      validFrom: isoOrNull(l.validFrom),
      validTo: null,
    })),
    ...past.map((l) => ({
      ...l,
      validFrom: isoOrNull(l.validFrom),
      validTo: iso(l.validTo),
    })),
  ];
  return occurrences(
    slots,
    from,
    to,
    holidays.map((h) => ({ start: iso(h.startDate), end: iso(h.endDate) }))
  );
}

const getNotes = (
  profile: SessionProfile,
  actor: Actor,
  range: Range,
  filters: Filters
) =>
  prisma.lessonNote.findMany({
    where: {
      establishmentId: profile.establishmentId,
      date: { gte: new Date(range.from), lte: new Date(range.to) },
      ...(filters.classId ? { classId: filters.classId } : {}),
      ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
      ...(filters.staffId ? { staffId: filters.staffId } : {}),
      AND: noteScope(actor),
    },
    include: noteInclude,
    orderBy: [{ date: "asc" }, { startTime: "asc" }],
  });

const timed = <T extends { date: Date }>(n: T) => ({ ...n, date: iso(n.date) });

/** Finds what is about a class, subject and day at once: a whole year holds
 *  thousands of sessions, too many to compare each with each lesson. */
type Placed = { classId: string; subjectId: string; date: string };
const placeOf = (x: Placed) => `${x.classId}:${x.subjectId}:${x.date}`;
function byPlace<T extends Placed>(list: T[]) {
  const map = new Map<string, T[]>();
  for (const item of list) {
    const same = map.get(placeOf(item));
    if (same) same.push(item);
    else map.set(placeOf(item), [item]);
  }
  return (x: Placed) => map.get(placeOf(x)) ?? [];
}

function rowOf(n: FullNote, actor: Actor, locale: string): SessionRow {
  const last = n.reviews[0];
  return {
    key: n.id,
    noteId: n.id,
    version: n.version,
    classId: n.classId,
    className: n.class.name,
    subjectId: n.subjectId,
    subject: subjectName(n.subject, locale),
    staffId: n.staffId,
    teacher: staffName(n.staff),
    date: iso(n.date),
    startTime: n.startTime ?? "",
    endTime: n.endTime ?? "",
    state: n.status,
    kind: n.kind,
    title: lessonTitle(n.syllabusLesson),
    lesson: n.lesson,
    homework: n.homework,
    dueDate: isoOrNull(n.dueDate),
    signedAt: n.signedAt?.toISOString() ?? null,
    returned:
      n.status === "draft" && last?.decision === "returned"
        ? last.remark
        : null,
    own: !!actor.staffId && n.staffId === actor.staffId,
  };
}

async function getNames(profile: SessionProfile, locale: string) {
  const [classes, subjects, staff] = await Promise.all([
    prisma.class.findMany({
      where: {
        establishmentId: profile.establishmentId,
        schoolYear: { isCurrent: true },
      },
      select: { id: true, name: true, level: true, sectionId: true },
      orderBy: { name: "asc" },
    }),
    prisma.subject.findMany({
      where: { establishmentId: profile.establishmentId },
      select: {
        id: true,
        nameFr: true,
        nameEn: true,
        section: { select: { code: true } },
      },
      orderBy: { nameFr: "asc" },
    }),
    prisma.staff.findMany({
      where: {
        establishmentId: profile.establishmentId,
        assignments: { some: { class: { schoolYear: { isCurrent: true } } } },
      },
      select: { id: true, firstName: true, lastName: true },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    }),
  ]);
  return {
    classes: new Map(classes.map((c) => [c.id, c])),
    subjects: new Map(
      subjects.map((s) => [
        s.id,
        { id: s.id, name: subjectName(s, locale), section: s.section.code },
      ])
    ),
    staff: new Map(staff.map((s) => [s.id, staffName(s)!])),
  };
}

/** The timetable and the book put side by side. */
export async function getSessions(
  profile: SessionProfile,
  locale: string,
  range: Range,
  filters: Filters = {}
): Promise<SessionRow[]> {
  const actor = await getActor(profile);
  const [settings, planned, notes, names, missed] = await Promise.all([
    getSettings(profile.establishmentId),
    getTimetable(profile, range, filters),
    getNotes(profile, actor, range, filters),
    getNames(profile, locale),
    getMissedLessons(profile.establishmentId, range, filters.classId),
  ]);
  const now = new Date();
  const tracked = iso(settings.trackedFrom);
  const used = new Set<string>();
  const byId = new Map(notes.map((n) => [n.id, n]));
  const notesAt = byPlace(notes.map(timed));
  const rows: SessionRow[] = [];
  for (const o of planned) {
    if (!inScope(actor, o)) continue;
    const found = notesAt(o).filter((n) => covers(n, o));
    // Signed first: a stray draft must not hide it.
    const best = found.find((n) => n.status !== "draft") ?? found[0];
    const note = best && byId.get(best.id);
    if (note && used.has(note.id)) continue;
    if (note) used.add(note.id);
    // Nothing was expected before the book was started.
    if (!note && o.date < tracked) continue;
    const state = stateOf(
      o,
      note ?? null,
      now,
      settings.signatureDelayHours,
      missed(o)
    );
    rows.push(
      note
        ? {
            ...rowOf(note, actor, locale),
            startTime: note.startTime ?? o.startTime,
            endTime: note.endTime ?? o.endTime,
            state,
          }
        : {
            key: `${o.classId}:${o.subjectId}:${o.date}:${o.startTime}`,
            noteId: null,
            version: 0,
            classId: o.classId,
            className: names.classes.get(o.classId)?.name ?? "—",
            subjectId: o.subjectId,
            subject: names.subjects.get(o.subjectId)?.name ?? "—",
            staffId: o.staffId,
            teacher: o.staffId ? (names.staff.get(o.staffId) ?? null) : null,
            date: o.date,
            startTime: o.startTime,
            endTime: o.endTime,
            state,
            kind: null,
            title: null,
            lesson: "",
            homework: null,
            dueDate: null,
            signedAt: null,
            returned: null,
            own: !!actor.staffId && o.staffId === actor.staffId,
          }
    );
  }
  // Outside the timetable.
  for (const n of notes) if (!used.has(n.id)) rows.push(rowOf(n, actor, locale));
  return rows.sort((a, b) =>
    `${a.date}${a.startTime}${a.className}`.localeCompare(
      `${b.date}${b.startTime}${b.className}`
    )
  );
}

/** From the day the book is kept, or from the sequence asked for. */
export async function getTrackedRange(
  profile: SessionProfile,
  sequence?: number,
  sectionId?: string
): Promise<Range> {
  const [settings, year] = await Promise.all([
    getSettings(profile.establishmentId),
    getYear(profile.establishmentId),
  ]);
  const today = schoolToday();
  let from = iso(settings.trackedFrom);
  let to = today;
  if (year) from = max(from, iso(year.startDate));
  if (sequence && year) {
    const section = sectionId ?? year.terms[0]?.sectionId;
    const s = sequencesOf(year, section ?? "").find((q) => q.rank === sequence);
    if (s?.start && s.end) {
      from = max(from, s.start);
      to = min(to, s.end);
    }
  }
  return { from, to };
}

export async function getLateSessions(
  profile: SessionProfile,
  locale: string,
  filters: Filters = {}
) {
  const section = filters.classId
    ? (await prisma.class.findUnique({
        where: { id: filters.classId },
        select: { sectionId: true },
      }))?.sectionId
    : undefined;
  const range = await getTrackedRange(profile, filters.sequence, section);
  const rows = await getSessions(profile, locale, range, filters);
  return {
    late: rows.filter((r) => r.state === "late"),
    waiting: rows.filter((r) => r.state === "signed"),
  };
}

// --- The books, teacher by teacher ----------------------------------------------

const inYear = (filters: Filters) => ({
  class: { schoolYear: { isCurrent: true } },
  ...(filters.classId ? { classId: filters.classId } : {}),
  ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
});

/** Every teacher of the year, even one who has signed nothing. With a teacher
 *  chosen, only their late sessions are counted. */
export async function getTeacherBooks(
  profile: SessionProfile,
  locale: string,
  filters: Filters = {}
): Promise<TeacherBook[]> {
  const { establishmentId } = profile;
  const scope = inYear(filters);
  const readable = {
    establishmentId,
    ...scope,
    AND: noteScope(await getActor(profile)),
  };
  const [staff, counts, { late }] = await Promise.all([
    prisma.staff.findMany({
      where: {
        establishmentId,
        OR: [
          { assignments: { some: scope } },
          { lessonNotes: { some: readable } },
        ],
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        assignments: {
          where: scope,
          select: {
            class: { select: { name: true } },
            subject: { select: { nameFr: true, nameEn: true } },
          },
        },
      },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }, { id: "asc" }],
    }),
    prisma.lessonNote.groupBy({
      by: ["staffId", "status"],
      where: readable,
      _count: true,
      _max: { date: true },
    }),
    getLateSessions(profile, locale, filters),
  ]);
  return staff.map((s) => {
    const subjects = new Map<string, string[]>();
    for (const a of s.assignments) {
      const name = subjectName(a.subject, locale);
      subjects.set(name, [...(subjects.get(name) ?? []), a.class.name]);
    }
    const own = counts.filter((c) => c.staffId === s.id);
    const countOf = (status: string) =>
      own.find((c) => c.status === status)?._count ?? 0;
    return {
      id: s.id,
      name: staffName(s)!,
      teaches: [...subjects].map(
        ([name, classes]) =>
          `${name} : ${classes
            .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
            .join(", ")}`
      ),
      signed: countOf("signed"),
      visaed: countOf("visaed"),
      late: late.filter((r) => r.staffId === s.id).length,
      lastDate:
        own
          .flatMap((c) => (c._max.date ? [iso(c._max.date)] : []))
          .sort()
          .at(-1) ?? null,
    };
  });
}

/** What one teacher has signed this year, latest first. */
export async function getTeacherBook(
  profile: SessionProfile,
  locale: string,
  staffId: string,
  filters: Filters,
  page: number,
  size: number
) {
  const actor = await getActor(profile);
  const where = {
    establishmentId: profile.establishmentId,
    staffId,
    ...inYear(filters),
    AND: noteScope(actor),
  };
  const [total, notes] = await Promise.all([
    prisma.lessonNote.count({ where }),
    prisma.lessonNote.findMany({
      where,
      include: noteInclude,
      orderBy: [{ date: "desc" }, { startTime: "desc" }, { id: "asc" }],
      skip: (page - 1) * size,
      take: size,
    }),
  ]);
  return { total, rows: notes.map((n) => rowOf(n, actor, locale)) };
}

// --- The form ------------------------------------------------------------------

/** Lists of the form, and what comes first in a new session. */
async function formContext(
  profile: SessionProfile,
  locale: string,
  classId: string,
  subjectId: string
) {
  const [year, klass, subject, enrolledCount, history] = await Promise.all([
    getYear(profile.establishmentId),
    prisma.class.findFirstOrThrow({
      where: { id: classId, establishmentId: profile.establishmentId },
    }),
    prisma.subject.findFirstOrThrow({
      where: { id: subjectId, establishmentId: profile.establishmentId },
    }),
    prisma.enrollment.count({ where: { classId, ...IN_CLASS } }),
    prisma.lessonNote.findMany({
      where: { classId, subjectId, syllabusLessonId: { not: null } },
      select: { date: true, syllabusLessonId: true, completed: true },
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
    }),
  ]);
  const syllabus = await prisma.syllabus.findUnique({
    where: {
      schoolYearId_subjectId_level: {
        schoolYearId: klass.schoolYearId,
        subjectId,
        level: klass.level,
      },
    },
    include: {
      modules: {
        orderBy: { order: "asc" },
        include: { lessons: { orderBy: { number: "asc" } } },
      },
    },
  });
  const today = schoolToday();
  const upcoming = await getTimetable(
    profile,
    { from: today, to: addDays(today, 28) },
    { classId, subjectId }
  );
  const sequences = sequencesOf(year, klass.sectionId);
  const options: FormOptions = {
    className: klass.name,
    subject: subjectName(subject, locale),
    sequences: sequences.map(({ id, name }) => ({ id, name })),
    lessons: (syllabus?.modules ?? []).flatMap((m) =>
      m.lessons.map((l) => ({
        id: l.id,
        number: l.number,
        title: l.title,
        isPractical: l.isPractical,
        module: `${m.order} · ${m.title}`,
        situationFamily: m.situationFamily,
        context: l.context ?? "",
        expectedAction: l.expectedAction ?? "",
        resources: l.resources ?? "",
      }))
    ),
    nextDates: [...new Set(upcoming.map((o) => o.date))],
    entry: syllabus?.entry ?? "life",
  };

  const defaults = async (slot: {
    date: string;
    startTime: string;
    endTime: string;
  }): Promise<SessionValues> => {
    const before = history.filter((h) => iso(h.date) <= slot.date);
    const last = before.at(-1);
    const done = new Set(
      before.flatMap((h) => (h.completed ? [h.syllabusLessonId] : []))
    );
    // Go on with the lesson under way, else take the next one.
    const lesson =
      (last && !done.has(last.syllabusLessonId)
        ? options.lessons.find((l) => l.id === last.syllabusLessonId)
        : undefined) ?? options.lessons.find((l) => !done.has(l.id));
    const roll = await getRoll(classId, slot);
    return {
      classId,
      subjectId,
      ...slot,
      enrolledCount: roll?.enrolled ?? enrolledCount,
      // No roll call: unknown, not zero.
      absentCount: roll?.absent ?? null,
      sequenceId:
        sequences.find(
          (s) =>
            s.start && s.end && s.start <= slot.date && slot.date <= s.end
        )?.id ?? null,
      syllabusLessonId: lesson?.id ?? null,
      kind: lesson?.isPractical ? "practical" : "course",
      completed: false,
      context: lesson?.context ?? "",
      expectedAction: lesson?.expectedAction ?? "",
      resources: lesson?.resources ?? "",
      lesson: "",
      steps: {},
      materials: "",
      homework: "",
      dueDate: "",
      observations: "",
      remediation: "",
    };
  };
  return { options, defaults };
}

const teaches = (profile: SessionProfile, classId: string, subjectId: string) =>
  prisma.staffAssignment.count({
    where: {
      staffId: profile.staffId ?? "",
      classId,
      subjectId,
      class: { schoolYear: { isCurrent: true } },
    },
  });

/** A new session, filled in from the timetable, the progression and the roll
 *  call. With `from`, the content of another session is taken over. */
export async function getNewForm(
  profile: SessionProfile,
  locale: string,
  slot: {
    classId: string;
    subjectId: string;
    date: string;
    startTime: string;
    endTime: string;
  },
  from?: string
): Promise<FormData | null> {
  if (!(await teaches(profile, slot.classId, slot.subjectId))) return null;
  const { classId, subjectId, ...time } = slot;
  const { options, defaults } = await formContext(profile, locale, classId, subjectId);
  let values = await defaults(time);
  const source = from
    ? await prisma.lessonNote.findFirst({
        where: { id: from, staffId: profile.staffId ?? "" },
      })
    : null;
  if (source) {
    const s = toValues(source);
    // Its lesson only if this class follows the same syllabus.
    const same = options.lessons.some((l) => l.id === s.syllabusLessonId);
    values = {
      ...values,
      syllabusLessonId: same ? s.syllabusLessonId : values.syllabusLessonId,
      kind: s.kind,
      context: s.context,
      expectedAction: s.expectedAction,
      resources: s.resources,
      lesson: s.lesson,
      steps: s.steps,
      materials: s.materials,
      homework: s.homework,
      dueDate: s.homework
        ? (options.nextDates.find((d) => d > slot.date) ?? "")
        : "",
    };
  }
  return {
    key: `${classId}:${subjectId}:${slot.date}:${slot.startTime}`,
    noteId: null,
    version: 0,
    status: null,
    values,
    options,
  };
}

export async function getExistingForm(
  profile: SessionProfile,
  locale: string,
  id: string
): Promise<FormData | null> {
  const note = await prisma.lessonNote.findFirst({
    where: { id, staffId: profile.staffId ?? "", establishmentId: profile.establishmentId },
  });
  if (!note) return null;
  const { options } = await formContext(profile, locale, note.classId, note.subjectId);
  return {
    key: note.id,
    noteId: note.id,
    version: note.version,
    status: note.status,
    values: toValues(note),
    options,
  };
}

/** The next lesson of a class and subject without a session yet. */
export async function getNextFreeSlot(
  profile: SessionProfile,
  locale: string,
  classId: string,
  subjectId: string,
  from: string
) {
  const rows = await getSessions(
    profile,
    locale,
    { from: addDays(from, -7), to: addDays(from, 21) },
    { classId, subjectId, staffId: profile.staffId ?? "" }
  );
  const free = rows.filter((r) => !r.noteId);
  return free.find((r) => r.date >= from) ?? free.at(-1) ?? null;
}

/** What a teacher needs to write without network: the last days and the two
 *  weeks to come. */
export async function getOfflineSessions(profile: SessionProfile, locale: string) {
  const today = schoolToday();
  const rows = (
    await getSessions(
      profile,
      locale,
      { from: addDays(today, -3), to: addDays(today, 14) },
      { staffId: profile.staffId ?? "" }
    )
  ).filter((r) => r.own && r.state !== "visaed");
  return formsOf(profile, locale, rows);
}

type FormSlot = Pick<
  SessionRow,
  "key" | "noteId" | "classId" | "subjectId" | "date" | "startTime" | "endTime"
>;

/** The form of each lesson given, already started or not. */
async function formsOf(profile: SessionProfile, locale: string, rows: FormSlot[]) {
  const contexts = new Map<string, ReturnType<typeof formContext>>();
  return Promise.all(
    rows.map(async (r): Promise<FormData> => {
      const pair = `${r.classId}:${r.subjectId}`;
      let context = contexts.get(pair);
      if (!context) {
        context = formContext(profile, locale, r.classId, r.subjectId);
        contexts.set(pair, context);
      }
      const { options, defaults } = await context;
      const note = r.noteId
        ? await prisma.lessonNote.findUnique({ where: { id: r.noteId } })
        : null;
      return {
        key: r.key,
        noteId: note?.id ?? null,
        version: note?.version ?? 0,
        status: note?.status ?? null,
        values: note
          ? toValues(note)
          : await defaults({
              date: r.date,
              startTime: r.startTime,
              endTime: r.endTime,
            }),
        options,
      };
    })
  );
}

/** The forms of lessons that a teacher gives, in the same order. */
export async function getLessonForms(
  profile: SessionProfile,
  locale: string,
  lessons: Omit<FormSlot, "key" | "noteId">[]
): Promise<FormData[]> {
  if (lessons.length === 0) return [];
  const notes = await prisma.lessonNote.findMany({
    where: {
      staffId: profile.staffId ?? "",
      establishmentId: profile.establishmentId,
      date: { in: [...new Set(lessons.map((l) => l.date))].map((d) => new Date(d)) },
    },
  });
  return formsOf(
    profile,
    locale,
    lessons.map((l) => {
      const found = notes
        .map((n) => ({ ...n, date: iso(n.date) }))
        .filter((n) => covers(n, { ...l, staffId: profile.staffId }));
      // Signed first: a stray draft must not hide it.
      const note = found.find((n) => n.status !== "draft") ?? found[0];
      return {
        ...l,
        key: note?.id ?? `${l.classId}:${l.subjectId}:${l.date}:${l.startTime}`,
        noteId: note?.id ?? null,
      };
    })
  );
}

/** One session, with its history, for whoever may read it. */
export async function getSessionDetail(
  profile: SessionProfile,
  locale: string,
  id: string
) {
  const actor = await getActor(profile);
  const n = await prisma.lessonNote.findFirst({
    where: { id, establishmentId: profile.establishmentId },
    include: {
      class: { select: { name: true } },
      subject: { select: { nameFr: true, nameEn: true } },
      staff: { select: { firstName: true, lastName: true } },
      sequence: { select: { name: true } },
      syllabusLesson: { include: { module: true } },
      reviews: {
        orderBy: { createdAt: "desc" },
        include: { reviewer: { select: nameSelect } },
      },
      comments: {
        orderBy: { createdAt: "asc" },
        include: { author: { select: nameSelect } },
      },
      revisions: {
        orderBy: { createdAt: "desc" },
        include: { author: { select: nameSelect } },
      },
      corrections: {
        orderBy: { createdAt: "desc" },
        include: {
          author: { select: nameSelect },
          decidedBy: { select: nameSelect },
        },
      },
    },
  });
  if (!n || !canRead(actor, n)) return null;
  const who = (u: Parameters<typeof userDisplayName>[0] | null) =>
    u ? userDisplayName(u) : "—";
  return {
    id: n.id,
    version: n.version,
    status: n.status,
    staffId: n.staffId,
    subjectId: n.subjectId,
    className: n.class.name,
    subject: subjectName(n.subject, locale),
    teacher: staffName(n.staff),
    sequence: n.sequence?.name ?? null,
    module: n.syllabusLesson
      ? `${n.syllabusLesson.module.order} · ${n.syllabusLesson.module.title}`
      : null,
    situationFamily: n.syllabusLesson?.module.situationFamily ?? null,
    title: lessonTitle(n.syllabusLesson),
    signedAt: n.signedAt?.toISOString() ?? null,
    deviceSignedAt: n.deviceSignedAt?.toISOString() ?? null,
    values: toValues(n),
    actor,
    reviews: n.reviews.map((r) => ({
      id: r.id,
      decision: r.decision,
      remark: r.remark,
      by: who(r.reviewer),
      at: r.createdAt.toISOString(),
    })),
    comments: n.comments.map((c) => ({
      id: c.id,
      text: c.text,
      by: who(c.author),
      at: c.createdAt.toISOString(),
    })),
    revisions: n.revisions.map((r) => ({
      id: r.id,
      reason: r.reason,
      by: who(r.author),
      at: r.createdAt.toISOString(),
      content: r.content as unknown as SessionValues,
    })),
    corrections: n.corrections.map((c) => ({
      id: c.id,
      reason: c.reason,
      status: c.status,
      by: who(c.author),
      at: c.createdAt.toISOString(),
      decidedBy: c.decidedBy ? who(c.decidedBy) : null,
      decidedAt: c.decidedAt?.toISOString() ?? null,
      before: c.before as unknown as SessionValues,
      after: c.after as unknown as SessionValues,
    })),
  };
}

// --- Progression ---------------------------------------------------------------

/** The class and subject pairs one may follow. */
async function getPairs(
  profile: SessionProfile,
  actor: Actor,
  locale: string,
  filters: Filters
) {
  const assignments = await prisma.staffAssignment.findMany({
    where: {
      class: {
        establishmentId: profile.establishmentId,
        schoolYear: { isCurrent: true },
      },
      ...(filters.classId ? { classId: filters.classId } : {}),
      ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
      ...(filters.staffId ? { staffId: filters.staffId } : {}),
      ...(readsSchool(actor)
        ? {}
        : {
            OR: [
              { staffId: actor.staffId ?? "" },
              { subjectId: { in: actor.leads } },
            ],
          }),
    },
    include: {
      class: { select: { name: true, level: true, sectionId: true, schoolYearId: true } },
      subject: { select: { nameFr: true, nameEn: true } },
      staff: { select: { firstName: true, lastName: true } },
    },
  });
  const pairs = new Map<
    string,
    {
      classId: string;
      className: string;
      level: string;
      sectionId: string;
      subjectId: string;
      subject: string;
      teachers: string[];
    }
  >();
  for (const a of assignments) {
    const key = `${a.classId}:${a.subjectId}`;
    const pair = pairs.get(key);
    if (pair) pair.teachers.push(staffName(a.staff)!);
    else {
      pairs.set(key, {
        classId: a.classId,
        className: a.class.name,
        level: a.class.level,
        sectionId: a.class.sectionId,
        subjectId: a.subjectId,
        subject: subjectName(a.subject, locale),
        teachers: [staffName(a.staff)!],
      });
    }
  }
  return [...pairs.values()].sort(
    (a, b) =>
      a.className.localeCompare(b.className, undefined, { numeric: true }) ||
      a.subject.localeCompare(b.subject)
  );
}

export async function getProgress(
  profile: SessionProfile,
  locale: string,
  filters: Filters
) {
  const actor = await getActor(profile);
  const [settings, year, pairs] = await Promise.all([
    getSettings(profile.establishmentId),
    getYear(profile.establishmentId),
    getPairs(profile, actor, locale, filters),
  ]);
  const today = schoolToday();
  const now = new Date();
  if (!year || pairs.length === 0) {
    return { lines: [], detail: null, threshold: settings.lateLessonThreshold };
  }
  const tracked = iso(settings.trackedFrom);
  const [planned, notes, syllabuses, moved] = await Promise.all([
    getTimetable(profile, { from: tracked, to: today }, filters),
    // The whole year: a lesson finished before the book started still counts.
    // A pair's rates are those of the pair, whoever teaches it.
    prisma.lessonNote.findMany({
      where: {
        establishmentId: profile.establishmentId,
        class: { schoolYearId: year.id },
        status: { not: "draft" },
        ...(filters.classId ? { classId: filters.classId } : {}),
        ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
        ...(filters.staffId ? { staffId: filters.staffId } : {}),
      },
      select: {
        classId: true,
        subjectId: true,
        staffId: true,
        date: true,
        startTime: true,
        endTime: true,
        status: true,
        completed: true,
        syllabusLessonId: true,
        enrolledCount: true,
        absentCount: true,
      },
      orderBy: { date: "asc" },
    }),
    prisma.syllabus.findMany({
      where: {
        schoolYearId: year.id,
        subjectId: { in: [...new Set(pairs.map((p) => p.subjectId))] },
      },
      include: {
        modules: {
          orderBy: { order: "asc" },
          include: { lessons: { orderBy: { number: "asc" } } },
        },
      },
    }),
    prisma.progressionItem.findMany({
      where: { classId: { in: [...new Set(pairs.map((p) => p.classId))] } },
    }),
  ]);
  const ownDate = new Map(
    moved.map((m) => [`${m.classId}:${m.syllabusLessonId}`, iso(m.plannedOn)])
  );
  const group = <T extends { classId: string; subjectId: string }>(list: T[]) => {
    const map = new Map<string, T[]>();
    for (const item of list) {
      const key = `${item.classId}:${item.subjectId}`;
      const found = map.get(key);
      if (found) found.push(item);
      else map.set(key, [item]);
    }
    return map;
  };
  const plannedBy = group(planned);
  const notesBy = group(notes.map((n) => ({ ...n, date: iso(n.date) })));

  const built = pairs.map((p) => {
    const key = `${p.classId}:${p.subjectId}`;
    const sequences = sequencesOf(year, p.sectionId);
    const syllabus = syllabuses.find(
      (s) => s.subjectId === p.subjectId && s.level === p.level
    );
    const all = (syllabus?.modules ?? [])
      .flatMap((m) => m.lessons)
      .map((l) => {
        const own = ownDate.get(`${p.classId}:${l.id}`);
        const date =
          own ??
          isoOrNull(l.plannedOn) ??
          sequences.find((s) => s.rank === l.sequenceRank)?.end ??
          null;
        // A class that moves a lesson may move it to another sequence.
        const rank =
          (own &&
            sequences.find(
              (s) => s.start && s.end && s.start <= own && own <= s.end
            )?.rank) ||
          l.sequenceRank;
        return { ...l, plannedOn: date, moved: !!own, rank };
      });
    const sequence = sequences.find((s) => s.rank === filters.sequence);
    const within = (date: string) =>
      !filters.sequence ||
      (!!sequence?.start && !!sequence.end && sequence.start <= date && date <= sequence.end);
    const lessons = all.filter(
      (l) => !filters.sequence || l.rank === filters.sequence
    );
    const pairNotes = notesBy.get(key) ?? [];
    const rates = computeRates({
      occurrences: (plannedBy.get(key) ?? []).filter((o) => within(o.date)),
      // Hours before the book was started have no planned hours to face.
      notes: pairNotes.map((n) =>
        n.date < tracked || !within(n.date)
          ? { ...n, startTime: null, endTime: null }
          : n
      ),
      lessons,
      now,
      today,
    });
    const line: ProgressLine = {
      classId: p.classId,
      className: p.className,
      subjectId: p.subjectId,
      subject: p.subject,
      teachers: p.teachers,
      rates,
    };
    return { line, sequences, lessons, pairNotes, syllabus };
  });

  const only = filters.classId && filters.subjectId ? built[0] : undefined;
  const detail = only && {
    syllabus: only.syllabus
      ? {
          validated: !!only.syllabus.validatedAt,
          entry: only.syllabus.entry,
        }
      : null,
    groups: [
      ...only.sequences,
      { id: "none", name: null, rank: null, start: null, end: null },
    ]
      .map((s) => ({
        id: s.id,
        name: s.name,
        start: s.start,
        end: s.end,
        lessons: only.lessons
          .filter((l) =>
            s.rank === null
              ? !only.sequences.some((q) => q.rank === l.rank)
              : l.rank === s.rank
          )
          .map((l): PlannedRow => {
            const doneOn =
              only.pairNotes.find(
                (n) => n.completed && n.syllabusLessonId === l.id
              )?.date ?? null;
            return {
              id: l.id,
              number: l.number,
              title: l.title,
              isPractical: l.isPractical,
              plannedOn: l.plannedOn,
              moved: l.moved,
              doneOn,
              late: !doneOn && !!l.plannedOn && l.plannedOn <= today,
              gap:
                doneOn && l.plannedOn
                  ? Math.round(
                      (Date.parse(doneOn) - Date.parse(l.plannedOn)) / 86_400_000
                    )
                  : null,
            };
          }),
      }))
      .filter((s) => s.lessons.length > 0),
  };
  return {
    lines: built.map((b) => b.line),
    detail: detail ?? null,
    threshold: settings.lateLessonThreshold,
  };
}

/** Choices of the filters, limited to what one may see. */
export async function getFilterOptions(profile: SessionProfile, locale: string) {
  const actor = await getActor(profile);
  const [names, year, pairs] = await Promise.all([
    getNames(profile, locale),
    getYear(profile.establishmentId),
    getPairs(profile, actor, locale, {}),
  ]);
  const classIds = new Set(pairs.map((p) => p.classId));
  const subjectIds = new Set(pairs.map((p) => p.subjectId));
  const teachers = new Set(pairs.flatMap((p) => p.teachers));
  const count = Math.max(
    0,
    ...[...new Set((year?.terms ?? []).map((t) => t.sectionId))].map(
      (id) => sequencesOf(year, id).length
    )
  );
  return {
    classes: [...names.classes.values()]
      .filter((c) => classIds.has(c.id))
      .map((c) => ({ id: c.id, name: c.name }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })),
    // Both sections have a "Mathématiques".
    subjects: [...names.subjects.values()]
      .filter((s) => subjectIds.has(s.id))
      .map((s, _, all) => ({
        id: s.id,
        name: all.some((o) => o.id !== s.id && o.name === s.name)
          ? `${s.name} (${s.section})`
          : s.name,
      })),
    teachers: [...names.staff]
      .filter(([, name]) => teachers.has(name))
      .map(([id, name]) => ({ id, name })),
    sequences: count,
    pairs: pairs.map((p) => ({ classId: p.classId, subjectId: p.subjectId })),
  };
}

// --- Visas ---------------------------------------------------------------------

export async function getVisaQueue(
  profile: SessionProfile,
  locale: string,
  filters: Filters
) {
  const actor = await getActor(profile);
  const year = await getYear(profile.establishmentId);
  const all = (
    await prisma.lessonNote.findMany({
      where: {
        establishmentId: profile.establishmentId,
        status: "signed",
        // Notes from before the signatures have no times: nothing to check.
        startTime: { not: null },
        ...(filters.classId ? { classId: filters.classId } : {}),
        ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
        ...(filters.staffId ? { staffId: filters.staffId } : {}),
      },
      include: {
        ...noteInclude,
        syllabusLesson: { include: { module: { select: { syllabusId: true } } } },
      },
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
    })
  ).filter((n) => canReview(actor, n));
  const notes = all.filter((n) => {
    if (!filters.sequence) return true;
    const s = sequencesOf(year, n.class.sectionId).find(
      (q) => q.rank === filters.sequence
    );
    const date = iso(n.date);
    return n.sequenceId
      ? n.sequenceId === s?.id
      : !!s?.start && !!s.end && s.start <= date && date <= s.end;
  });

  const corrections = await prisma.lessonCorrection.findMany({
    where: {
      status: "pending",
      note: { establishmentId: profile.establishmentId },
    },
    include: {
      author: { select: nameSelect },
      note: { include: { class: true, subject: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  let planned: Occurrence[] = [];
  let earlier: { id: string; number: number; syllabusId: string }[] = [];
  let taught = new Set<string>();
  if (notes.length > 0) {
    const classIds = [...new Set(notes.map((n) => n.classId))];
    const syllabusIds = [
      ...new Set(notes.flatMap((n) => n.syllabusLesson?.module.syllabusId ?? [])),
    ];
    const [occ, lessons, touched] = await Promise.all([
      getTimetable(
        profile,
        { from: iso(notes[0].date), to: iso(notes.at(-1)!.date) },
        filters
      ),
      prisma.syllabusLesson.findMany({
        where: { module: { syllabusId: { in: syllabusIds } }, isPractical: false },
        select: { id: true, number: true, module: { select: { syllabusId: true } } },
      }),
      prisma.lessonNote.findMany({
        where: {
          classId: { in: classIds },
          status: { not: "draft" },
          syllabusLessonId: { not: null },
        },
        select: { classId: true, syllabusLessonId: true },
      }),
    ]);
    planned = occ;
    earlier = lessons.map((l) => ({
      id: l.id,
      number: l.number,
      syllabusId: l.module.syllabusId,
    }));
    taught = new Set(touched.map((t) => `${t.classId}:${t.syllabusLessonId}`));
  }

  const plannedAt = byPlace(planned);
  const rows = notes.map((n): VisaRow => {
    const flags: VisaRow["flags"] = [];
    const at = timed(n);
    const matching = plannedAt(at).filter((o) => covers(at, o));
    if (matching.length === 0) flags.push({ kind: "offTimetable", detail: "" });
    else {
      const due = matching.reduce(
        (sum, o) => sum + duration(o.startTime, o.endTime),
        0
      );
      const done = duration(n.startTime!, n.endTime!);
      if (due !== done) {
        flags.push({ kind: "duration", detail: `${done}/${due}` });
      }
    }
    const lesson = n.syllabusLesson;
    if (lesson && !lesson.isPractical) {
      const skipped = earlier
        .filter(
          (l) =>
            l.syllabusId === lesson.module.syllabusId &&
            l.number < lesson.number &&
            !taught.has(`${n.classId}:${l.id}`)
        )
        .map((l) => l.number)
        .sort((a, b) => a - b);
      if (skipped.length > 0) {
        flags.push({ kind: "skipped", detail: skipped.join(", ") });
      }
    }
    return {
      ...rowOf(n, actor, locale),
      flags,
      steps: toValues(n).steps,
      enrolledCount: n.enrolledCount,
      absentCount: n.absentCount,
    };
  });
  return {
    rows,
    corrections: corrections
      .filter((c) => !actor.staffId || c.note.staffId !== actor.staffId)
      .map(
        (c): CorrectionRow => ({
          id: c.id,
          noteId: c.noteId,
          label: `${c.note.class.name}, ${subjectName(c.note.subject, locale)}`,
          teacher: c.author ? userDisplayName(c.author) : "—",
          date: iso(c.note.date),
          reason: c.reason,
          before: c.before as unknown as SessionValues,
          after: c.after as unknown as SessionValues,
        })
      ),
  };
}

/** Own classes with the same subject, to take a session over. */
export async function getCopyTargets(
  profile: SessionProfile,
  locale: string,
  note: { classId: string; subjectId: string; date: string }
) {
  const others = await prisma.staffAssignment.findMany({
    where: {
      staffId: profile.staffId ?? "",
      subjectId: note.subjectId,
      classId: { not: note.classId },
      class: { schoolYear: { isCurrent: true } },
    },
    select: { class: { select: { id: true, name: true } } },
    orderBy: { class: { name: "asc" } },
  });
  return Promise.all(
    others.map(async ({ class: c }) => ({
      ...c,
      slot: await getNextFreeSlot(
        profile,
        locale,
        c.id,
        note.subjectId,
        note.date
      ),
    }))
  );
}

/** What was done the time before. */
export const getPreviousSession = (
  profile: SessionProfile,
  v: { classId: string; subjectId: string; date: string; startTime: string }
) =>
  prisma.lessonNote.findFirst({
    where: {
      establishmentId: profile.establishmentId,
      classId: v.classId,
      subjectId: v.subjectId,
      status: { not: "draft" },
      OR: [
        { date: { lt: new Date(v.date) } },
        { date: new Date(v.date), startTime: { lt: v.startTime } },
      ],
    },
    select: { id: true, date: true, lesson: true, homework: true },
    orderBy: [{ date: "desc" }, { startTime: "desc" }],
  });

/** The signed sessions of a class, as the printed register shows them. */
export async function getRegister(
  profile: SessionProfile,
  locale: string,
  filters: Filters
) {
  const { establishmentId } = profile;
  const [klass, year] = await Promise.all([
    prisma.class.findFirst({
      where: {
        id: filters.classId,
        establishmentId,
        schoolYear: { isCurrent: true },
      },
      include: { schoolYear: { select: { label: true } } },
    }),
    getYear(establishmentId),
  ]);
  if (!klass || !year) return null;
  const sequence = sequencesOf(year, klass.sectionId).find(
    (s) => s.rank === filters.sequence
  );
  const notes = await prisma.lessonNote.findMany({
    where: {
      establishmentId,
      classId: klass.id,
      status: { not: "draft" },
      ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
      ...(filters.staffId ? { staffId: filters.staffId } : {}),
      ...(filters.sequence
        ? {
            OR: [
              { sequenceId: sequence?.id ?? "none" },
              ...(sequence?.start && sequence.end
                ? [
                    {
                      sequenceId: null,
                      date: {
                        gte: new Date(sequence.start),
                        lte: new Date(sequence.end),
                      },
                    },
                  ]
                : []),
            ],
          }
        : {}),
    },
    include: {
      subject: { select: { nameFr: true, nameEn: true } },
      staff: { select: { firstName: true, lastName: true } },
      syllabusLesson: { include: { module: true } },
      reviews: {
        where: { decision: "visaed" },
        orderBy: { createdAt: "desc" },
        take: 1,
        include: { reviewer: { select: nameSelect } },
      },
    },
    orderBy: [{ date: "asc" }, { startTime: "asc" }],
  });
  return {
    className: klass.name,
    year: klass.schoolYear.label,
    notes: notes.map((n) => {
      const visa = n.status === "visaed" ? n.reviews[0] : undefined;
      const steps = toValues(n).steps;
      return {
        id: n.id,
        date: n.date,
        startTime: n.startTime,
        endTime: n.endTime,
        subject: subjectName(n.subject, locale),
        teacher: staffName(n.staff) ?? "—",
        staffId: n.staffId,
        module: n.syllabusLesson
          ? `${n.syllabusLesson.module.order} · ${n.syllabusLesson.module.title}`
          : null,
        title: lessonTitle(n.syllabusLesson),
        kind: n.kind,
        lesson: n.lesson,
        steps: STEP_KINDS.flatMap((key) =>
          steps[key] ? [{ key, text: steps[key] }] : []
        ),
        homework: n.homework,
        dueDate: n.dueDate,
        enrolledCount: n.enrolledCount,
        absentCount: n.absentCount,
        signedAt: n.signedAt,
        visa: visa
          ? {
              by: visa.reviewer ? userDisplayName(visa.reviewer) : "—",
              byId: visa.reviewerId,
              at: visa.createdAt,
              remark: visa.remark,
            }
          : null,
      };
    }),
  };
}
