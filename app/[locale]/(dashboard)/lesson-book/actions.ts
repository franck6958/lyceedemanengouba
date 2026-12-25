"use server";

import { revalidatePath } from "next/cache";
import { logAudit } from "@/lib/audit";
import { requireActionProfile } from "@/lib/auth/session";
import { IN_CLASS } from "@/lib/next-year";
import { formatDate } from "@/lib/format";
import { Prisma } from "@/lib/generated/prisma/client";
import {
  contentChanges,
  hasStarted,
  matchingLesson,
  type SessionContent,
} from "@/lib/lesson-session";
import { contentOf } from "@/lib/lesson-sessions";
import { prisma } from "@/lib/prisma";
import {
  correctionSchema,
  type CorrectionValues,
  dueInTime,
  sessionSchema,
  type SessionValues,
} from "@/lib/validation/lesson-book";

type Failure =
  | "invalid"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "locked"
  | "exists"
  | "early"
  | "remark"
  | "unchanged";
type Result<T = object> = ({ success: true } & T) | { error: Failure };

/** Content as it is stored; homework and its date go together. */
function stored(content: Partial<SessionContent>) {
  const { steps, dueDate, ...rest } = content;
  return {
    ...rest,
    ...(steps === undefined
      ? {}
      : { steps: Object.keys(steps).length ? steps : Prisma.DbNull }),
    ...(dueDate === undefined
      ? {}
      : { dueDate: dueDate ? new Date(dueDate) : null }),
  };
}

const tidy = (content: SessionContent): SessionContent =>
  content.homework ? content : { ...content, dueDate: null };

/** Who was there, from the roll call of the lesson or of the day. */
async function headcount(
  classId: string,
  date: Date,
  hours: { startTime: string; endTime: string },
) {
  const calls = await prisma.lessonRollCall.findMany({
    where: { classId, date },
    select: {
      startTime: true,
      endTime: true,
      entries: { select: { present: true } },
    },
  });
  const entries =
    matchingLesson(hours, calls)?.entries ??
    (calls.length === 0
      ? await prisma.attendanceRecord.findMany({
          where: { classId, date },
          select: { present: true },
        })
      : []);
  if (entries.length > 0) {
    return {
      enrolledCount: entries.length,
      absentCount: entries.filter((e) => !e.present).length,
    };
  }
  return {
    enrolledCount: await prisma.enrollment.count({
      where: { classId, ...IN_CLASS },
    }),
    absentCount: null,
  };
}

/** Writes a session of the teacher, as a draft or signed. */
export async function saveSession(
  values: SessionValues,
): Promise<Result<{ id: string; version: number }>> {
  const profile = await requireActionProfile("enseignant");
  const parsed = sessionSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" };
  const { staffId, establishmentId } = profile;
  const v = parsed.data;
  if (!staffId) return { error: "forbidden" };

  // Only what they teach, this year.
  const assignment = await prisma.staffAssignment.findFirst({
    where: {
      staffId,
      classId: v.classId,
      subjectId: v.subjectId,
      class: { establishmentId, schoolYear: { isCurrent: true } },
    },
    select: {
      class: {
        select: {
          sectionId: true,
          schoolYearId: true,
          schoolYear: { select: { startDate: true, endDate: true } },
        },
      },
    },
  });
  if (!assignment) return { error: "forbidden" };
  const { sectionId, schoolYearId, schoolYear } = assignment.class;
  if (
    v.date < formatDate(schoolYear.startDate) ||
    v.date > formatDate(schoolYear.endDate)
  )
    return { error: "invalid" };
  if (
    v.sequenceId &&
    !(await prisma.sequence.count({
      where: { id: v.sequenceId, term: { sectionId, schoolYearId } },
    }))
  )
    return { error: "invalid" };
  if (v.sign && !hasStarted(v.date, v.startTime, new Date()))
    return { error: "early" };

  const date = new Date(v.date);
  const overlapping = await prisma.lessonNote.count({
    where: {
      staffId,
      classId: v.classId,
      date,
      startTime: { lt: v.endTime },
      endTime: { gt: v.startTime },
      ...(v.id ? { id: { not: v.id } } : {}),
    },
  });
  if (overlapping > 0) return { error: "exists" };

  const data = {
    classId: v.classId,
    subjectId: v.subjectId,
    date,
    startTime: v.startTime,
    endTime: v.endTime,
    sequenceId: v.sequenceId,
    ...stored(tidy(v.content)),
    ...(v.sign
      ? {
          status: "signed" as const,
          signedAt: new Date(),
          ...(await headcount(v.classId, date, v)),
        }
      : {}),
  };
  let id = v.id;
  let version = 1;
  try {
    if (id) {
      // Decided by the database: a visa given meanwhile wins, and so does a
      // change made on another device. A signed session is only signed again.
      const { count } = await prisma.lessonNote.updateMany({
        where: {
          id,
          staffId,
          establishmentId,
          version: v.version,
          status: v.sign ? { in: ["draft", "signed"] } : "draft",
        },
        data: { ...data, version: { increment: 1 } },
      });
      if (count === 0) {
        const current = await prisma.lessonNote.findFirst({
          where: { id, staffId, establishmentId },
          select: { status: true, version: true },
        });
        if (!current) return { error: "not_found" };
        return {
          error:
            current.status === "visaed" || current.version === v.version
              ? "locked"
              : "conflict",
        };
      }
      version = v.version + 1;
    } else {
      const note = await prisma.lessonNote.create({
        data: { ...data, lesson: v.content.lesson, staffId, establishmentId },
      });
      id = note.id;
    }
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      return { error: "exists" };
    throw error;
  }
  await logAudit(
    profile,
    v.sign ? "sign" : v.id ? "update" : "create",
    "lesson_note",
    id,
  );
  revalidatePath("/", "layout");
  return { success: true, id, version };
}

/** Only drafts: what was signed stays in the book. */
export async function deleteSession(id: string): Promise<Result> {
  const profile = await requireActionProfile("enseignant");
  const { count } = await prisma.lessonNote.deleteMany({
    where: {
      id,
      status: "draft",
      staffId: profile.staffId ?? "",
      establishmentId: profile.establishmentId,
    },
  });
  if (count === 0) return { error: "not_found" };
  await logAudit(profile, "delete", "lesson_note", id);
  revalidatePath("/", "layout");
  return { success: true };
}

/** Asks for a change after the visa; the session itself does not move. */
export async function requestCorrection(
  values: CorrectionValues,
): Promise<Result> {
  const profile = await requireActionProfile("enseignant");
  const parsed = correctionSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" };
  const { id, version, reason, content } = parsed.data;
  const note = await prisma.lessonNote.findFirst({
    where: {
      id,
      staffId: profile.staffId ?? "",
      establishmentId: profile.establishmentId,
      status: "visaed",
    },
  });
  if (!note) return { error: "not_found" };
  if (!dueInTime(content, formatDate(note.date))) return { error: "invalid" };
  const changes = contentChanges(contentOf(note), tidy(content));
  if (!changes) return { error: "unchanged" };

  const saved = await prisma.$transaction(async (tx) => {
    // Raising the version keeps two requests from passing at once.
    const { count } = await tx.lessonNote.updateMany({
      where: {
        id,
        version,
        status: "visaed",
        corrections: { none: { status: "pending" } },
      },
      data: { version: { increment: 1 } },
    });
    if (count === 0) return null;
    return tx.lessonCorrection.create({
      data: { noteId: id, authorId: profile.id, reason, ...changes },
    });
  });
  if (!saved) return { error: "conflict" };
  await logAudit(profile, "create", "lesson_correction", saved.id);
  revalidatePath("/", "layout");
  return { success: true };
}

/** Nobody answers for their own sessions. */
const others = (staffId: string | null): Prisma.LessonNoteWhereInput =>
  staffId ? { OR: [{ staffId: null }, { staffId: { not: staffId } }] } : {};

/**
 * Stamps sessions as they were read: one changed since then is left aside and
 * has to be read again.
 */
export async function visaSessions(
  sessions: { id: string; version: number }[],
  remark = "",
): Promise<Result<{ done: number; skipped: number }>> {
  const profile = await requireActionProfile("censeur");
  const text = remark.trim().slice(0, 500) || null;
  if (sessions.length === 0 || sessions.length > 200)
    return { error: "invalid" };
  const done: string[] = [];
  await prisma.$transaction(
    async (tx) => {
      for (const { id, version } of sessions) {
        const { count } = await tx.lessonNote.updateMany({
          where: {
            id,
            version,
            status: "signed",
            establishmentId: profile.establishmentId,
            ...others(profile.staffId),
          },
          data: {
            status: "visaed",
            visaedAt: new Date(),
            visaedById: profile.id,
            version: { increment: 1 },
          },
        });
        if (count > 0) done.push(id);
      }
      await tx.lessonReview.createMany({
        data: done.map((noteId) => ({
          noteId,
          reviewerId: profile.id,
          decision: "visaed" as const,
          remark: text,
        })),
      });
    },
    { timeout: 30_000 },
  );
  for (const id of done) await logAudit(profile, "visa", "lesson_note", id);
  if (done.length === 0) return { error: "conflict" };
  revalidatePath("/", "layout");
  return {
    success: true,
    done: done.length,
    skipped: sessions.length - done.length,
  };
}

/** Sends a session back: it is a draft again, and families lose sight of it. */
export async function returnSession(
  id: string,
  version: number,
  remark: string,
): Promise<Result> {
  const profile = await requireActionProfile("censeur");
  const text = remark.trim().slice(0, 500);
  if (!text) return { error: "remark" };
  const returned = await prisma.$transaction(async (tx) => {
    const { count } = await tx.lessonNote.updateMany({
      where: {
        id,
        version,
        status: "signed",
        establishmentId: profile.establishmentId,
        ...others(profile.staffId),
      },
      data: { status: "draft", signedAt: null, version: { increment: 1 } },
    });
    if (count === 0) return false;
    await tx.lessonReview.create({
      data: {
        noteId: id,
        reviewerId: profile.id,
        decision: "returned",
        remark: text,
      },
    });
    return true;
  });
  if (!returned) return { error: "conflict" };
  await logAudit(profile, "return", "lesson_note", id);
  revalidatePath("/", "layout");
  return { success: true };
}

/** Accepts or refuses a change; a refusal says why. */
export async function decideCorrection(
  id: string,
  accepted: boolean,
  reply = "",
): Promise<Result> {
  const profile = await requireActionProfile("censeur");
  const text = reply.trim().slice(0, 500) || null;
  if (!accepted && !text) return { error: "remark" };
  const done = await prisma.$transaction(async (tx) => {
    const correction = await tx.lessonCorrection.findFirst({
      where: {
        id,
        note: {
          establishmentId: profile.establishmentId,
          ...others(profile.staffId),
        },
      },
    });
    if (!correction) return false;
    const { count } = await tx.lessonCorrection.updateMany({
      where: { id, status: "pending" },
      data: {
        status: accepted ? "accepted" : "refused",
        reply: text,
        decidedById: profile.id,
        decidedAt: new Date(),
      },
    });
    if (count === 0) return false;
    if (accepted) {
      await tx.lessonNote.update({
        where: { id: correction.noteId },
        data: {
          ...stored(correction.after as Partial<SessionContent>),
          version: { increment: 1 },
        },
      });
    }
    return true;
  });
  if (!done) return { error: "not_found" };
  await logAudit(
    profile,
    accepted ? "accept" : "refuse",
    "lesson_correction",
    id,
  );
  revalidatePath("/", "layout");
  return { success: true };
}
