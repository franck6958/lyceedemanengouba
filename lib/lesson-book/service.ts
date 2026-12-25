import "server-only";
import { logAudit } from "@/lib/audit";
import type { SessionProfile } from "@/lib/auth/session";
import { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import {
  reasonSchema,
  remarkSchema,
  type SessionPayload,
  sessionPayloadSchema,
  type SessionValues,
  sessionValuesSchema,
} from "@/lib/validation/lesson-book";
import { getActor } from "./actor";
import { changedFields, toColumns, toValues } from "./content";
import {
  canAskCorrection,
  canComment,
  canDecideCorrection,
  canDelete,
  canReview,
  canWrite,
  instant,
} from "./rules";

/*
 * Every write of the lesson book goes through here. Rights are checked on what
 * the database holds, and the lock is part of the UPDATE itself: a visa given
 * between the reading and the writing still wins.
 */

export type SaveResult =
  | { ok: true; id: string; version: number; status: "draft" | "signed" }
  | {
      error:
        | "invalid"
        | "forbidden"
        | "too_early"
        | "empty"
        | "gone"
        | "already_signed";
    }
  /** Changed elsewhere, or the same lesson written twice. */
  | {
      error: "conflict";
      server: { id: string; version: number; at: string; values: SessionValues };
    }
  | { error: "locked"; id: string };

const find = (profile: SessionProfile, id: string) =>
  prisma.lessonNote.findFirst({
    where: { id, establishmentId: profile.establishmentId },
  });
type Note = NonNullable<Awaited<ReturnType<typeof find>>>;

const conflictWith = (n: Note): SaveResult => ({
  error: "conflict",
  server: {
    id: n.id,
    version: n.version,
    at: n.updatedAt.toISOString(),
    values: toValues(n),
  },
});

/** What they teach this year; and the syllabus lesson and sequence are of that
 *  class. */
async function mayTeach(profile: SessionProfile, v: SessionValues) {
  const { staffId, establishmentId } = profile;
  if (!staffId) return false;
  const assignment = await prisma.staffAssignment.findFirst({
    where: {
      staffId,
      classId: v.classId,
      subjectId: v.subjectId,
      class: { establishmentId, schoolYear: { isCurrent: true } },
    },
    select: {
      class: { select: { level: true, schoolYearId: true, sectionId: true } },
    },
  });
  if (!assignment) return false;
  const { level, schoolYearId, sectionId } = assignment.class;
  const [lesson, sequence] = await Promise.all([
    v.syllabusLessonId
      ? prisma.syllabusLesson.count({
          where: {
            id: v.syllabusLessonId,
            module: {
              syllabus: { level, schoolYearId, subjectId: v.subjectId },
            },
          },
        })
      : 1,
    v.sequenceId
      ? prisma.sequence.count({
          where: { id: v.sequenceId, term: { schoolYearId, sectionId } },
        })
      : 1,
  ]);
  return lesson === 1 && sequence === 1;
}

export async function saveSession(
  profile: SessionProfile,
  input: SessionPayload
): Promise<SaveResult> {
  const parsed = sessionPayloadSchema.safeParse(input);
  if (!parsed.success) return { error: "invalid" };
  const p = parsed.data as SessionPayload;
  const v = p.values;
  const actor = await getActor(profile);
  if (actor.role !== "enseignant" || !actor.staffId) {
    return { error: "forbidden" };
  }
  const signing = p.action === "sign";
  const now = new Date();
  if (signing && !v.lesson) return { error: "empty" };
  if (signing && instant(v.date, v.startTime) > now) {
    return { error: "too_early" };
  }

  const existing = p.id
    ? await find(profile, p.id)
    : await prisma.lessonNote.findFirst({
        where: {
          clientId: p.clientId,
          establishmentId: profile.establishmentId,
        },
      });
  if (p.id && !existing) return { error: "gone" };
  if (existing) {
    if (existing.staffId !== actor.staffId) return { error: "forbidden" };
    // The answer was lost on the way: it is already done.
    if (existing.lastMutationId === p.mutationId) {
      return {
        ok: true,
        id: existing.id,
        version: existing.version,
        status: existing.status === "draft" ? "draft" : "signed",
      };
    }
    if (existing.status === "visaed") {
      return { error: "locked", id: existing.id };
    }
    if (!canWrite(actor, existing)) return { error: "forbidden" };
  }
  if (!(await mayTeach(profile, v))) return { error: "forbidden" };

  const data = {
    ...toColumns(v),
    lastMutationId: p.mutationId,
    ...(signing
      ? {
          status: "signed" as const,
          signedAt: now,
          deviceSignedAt: p.deviceAt ? new Date(p.deviceAt) : null,
        }
      : {}),
  };

  try {
    if (!existing) {
      const note = await prisma.lessonNote.create({
        data: {
          ...data,
          staffId: actor.staffId,
          establishmentId: profile.establishmentId,
          clientId: p.clientId,
        },
      });
      await logAudit(profile, signing ? "sign" : "create", "lesson_note", note.id);
      return { ok: true, id: note.id, version: 1, status: note.status === "draft" ? "draft" : "signed" };
    }

    if (existing.version !== p.baseVersion) return conflictWith(existing);
    // Families already read it: it can't quietly become a draft again.
    if (!signing && existing.status === "signed") {
      return { error: "already_signed" };
    }
    const before = toValues(existing);
    const keep =
      (existing.status === "signed" || p.overwrite) &&
      changedFields(before, v).length > 0;
    const saved = await prisma.$transaction(async (db) => {
      const { count } = await db.lessonNote.updateMany({
        where: {
          id: existing.id,
          staffId: actor.staffId,
          version: p.baseVersion,
          status: { not: "visaed" },
        },
        data: { ...data, version: { increment: 1 } },
      });
      if (count === 1 && keep) {
        await db.lessonRevision.create({
          data: {
            noteId: existing.id,
            authorId: profile.id,
            reason: p.overwrite ? "conflict" : "edited",
            content: before,
          },
        });
      }
      return count === 1;
    });
    if (!saved) {
      const latest = await find(profile, existing.id);
      if (!latest) return { error: "gone" };
      return latest.status === "visaed"
        ? { error: "locked", id: latest.id }
        : conflictWith(latest);
    }
    await logAudit(profile, signing ? "sign" : "update", "lesson_note", existing.id);
    return {
      ok: true,
      id: existing.id,
      version: existing.version + 1,
      status: signing ? "signed" : "draft",
    };
  } catch (error) {
    if ((error as { code?: string }).code !== "P2002") throw error;
    // The same lesson exists: written on another device, or sent twice at once.
    const twin = await prisma.lessonNote.findFirst({
      where: {
        OR: [
          { clientId: p.clientId },
          {
            classId: v.classId,
            subjectId: v.subjectId,
            date: new Date(v.date),
            startTime: v.startTime,
          },
        ],
        staffId: actor.staffId,
        establishmentId: profile.establishmentId,
        ...(existing ? { id: { not: existing.id } } : {}),
      },
    });
    if (!twin) throw error;
    if (twin.lastMutationId === p.mutationId) {
      return { ok: true, id: twin.id, version: twin.version, status: signing ? "signed" : "draft" };
    }
    return twin.status === "visaed"
      ? { error: "locked", id: twin.id }
      : conflictWith(twin);
  }
}

/** The version set aside when the user keeps the other one. */
export async function archiveVersion(
  profile: SessionProfile,
  id: string,
  values: unknown
) {
  const parsed = sessionValuesSchema.safeParse(values);
  const [actor, note] = await Promise.all([getActor(profile), find(profile, id)]);
  if (!parsed.success) return { error: "invalid" as const };
  if (!note || actor.role !== "enseignant" || note.staffId !== actor.staffId) {
    return { error: "forbidden" as const };
  }
  await prisma.lessonRevision.create({
    data: {
      noteId: id,
      authorId: profile.id,
      reason: "conflict",
      content: parsed.data,
    },
  });
  return { ok: true as const };
}

export async function deleteDraft(profile: SessionProfile, id: string) {
  const [actor, note] = await Promise.all([getActor(profile), find(profile, id)]);
  if (!note || !canDelete(actor, note)) return { error: "forbidden" as const };
  const { count } = await prisma.lessonNote.deleteMany({
    where: { id, status: "draft", staffId: actor.staffId },
  });
  if (count === 0) return { error: "forbidden" as const };
  await logAudit(profile, "delete", "lesson_note", id);
  return { ok: true as const };
}

/**
 * Visa or return, one or several. Each carries the version that was read:
 * one changed since is left alone and reported.
 */
export async function reviewSessions(
  profile: SessionProfile,
  items: { id: string; version: number }[],
  decision: "visaed" | "returned",
  remark = ""
) {
  const parsed = remarkSchema.safeParse(remark);
  if (!parsed.success || items.length === 0 || items.length > 200) {
    return { error: "invalid" as const };
  }
  if (decision === "returned" && !parsed.data) {
    return { error: "remark_required" as const };
  }
  const actor = await getActor(profile);
  if (actor.role !== "censeur") return { error: "forbidden" as const };
  const notes = await prisma.lessonNote.findMany({
    where: {
      id: { in: items.map((i) => i.id) },
      establishmentId: profile.establishmentId,
    },
  });
  let done = 0;
  for (const { id, version } of items) {
    const note = notes.find((n) => n.id === id);
    if (!note || !canReview(actor, note)) continue;
    const saved = await prisma.$transaction(async (db) => {
      const { count } = await db.lessonNote.updateMany({
        where: { id, version, status: "signed" },
        data:
          decision === "visaed"
            ? { status: "visaed", visaedAt: new Date() }
            : { status: "draft", signedAt: null, version: { increment: 1 } },
      });
      if (count === 0) return false;
      await db.lessonReview.create({
        data: {
          noteId: id,
          reviewerId: profile.id,
          decision,
          remark: parsed.data || null,
        },
      });
      return true;
    });
    if (saved) {
      done++;
      await logAudit(profile, decision === "visaed" ? "visa" : "return", "lesson_note", id);
    }
  }
  return { ok: true as const, done, skipped: items.length - done };
}

export async function addComment(
  profile: SessionProfile,
  id: string,
  text: string
) {
  const parsed = remarkSchema.min(1).safeParse(text);
  const [actor, note] = await Promise.all([getActor(profile), find(profile, id)]);
  if (!parsed.success) return { error: "invalid" as const };
  if (!note || !canComment(actor, note)) return { error: "forbidden" as const };
  await prisma.lessonComment.create({
    data: { noteId: id, authorId: profile.id, text: parsed.data },
  });
  await logAudit(profile, "comment", "lesson_note", id);
  return { ok: true as const };
}

/** The author of a visaed session proposes another content, with a reason. */
export async function askCorrection(
  profile: SessionProfile,
  id: string,
  reason: string,
  values: unknown
) {
  const why = reasonSchema.safeParse(reason);
  const parsed = sessionValuesSchema.safeParse(values);
  if (!why.success) return { error: "reason_required" as const };
  if (!parsed.success || !parsed.data.lesson) {
    return { error: "invalid" as const };
  }
  const after = parsed.data as SessionValues;
  const [actor, note] = await Promise.all([getActor(profile), find(profile, id)]);
  if (!note || !canAskCorrection(actor, note)) {
    return { error: "forbidden" as const };
  }
  const before = toValues(note);
  // A correction is about the session, not about moving it to another class.
  if (after.classId !== before.classId || after.subjectId !== before.subjectId) {
    return { error: "invalid" as const };
  }
  if (!(await mayTeach(profile, after))) return { error: "forbidden" as const };
  if (changedFields(before, after).length === 0) {
    return { error: "unchanged" as const };
  }
  const created = await prisma.$transaction(
    async (db) => {
      const waiting = await db.lessonCorrection.count({
        where: { noteId: id, status: "pending" },
      });
      if (waiting > 0) return null;
      return db.lessonCorrection.create({
        data: { noteId: id, authorId: profile.id, reason: why.data, before, after },
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  ).catch((error) => {
    if ((error as { code?: string }).code === "P2034") return null;
    throw error;
  });
  if (!created) return { error: "already_asked" as const };
  await logAudit(profile, "ask_correction", "lesson_note", id, {
    reason: why.data,
  });
  return { ok: true as const };
}

/** The censeur accepts, and only then the visaed content changes. */
export async function decideCorrection(
  profile: SessionProfile,
  correctionId: string,
  accept: boolean
) {
  const actor = await getActor(profile);
  const correction = await prisma.lessonCorrection.findFirst({
    where: {
      id: correctionId,
      status: "pending",
      note: { establishmentId: profile.establishmentId },
    },
    include: { note: true },
  });
  if (!correction || !canDecideCorrection(actor, correction.note)) {
    return { error: "forbidden" as const };
  }
  const after = sessionValuesSchema.safeParse(correction.after);
  if (accept && !after.success) return { error: "invalid" as const };
  try {
    const decided = await prisma.$transaction(async (db) => {
      const { count } = await db.lessonCorrection.updateMany({
        where: { id: correctionId, status: "pending" },
        data: {
          status: accept ? "accepted" : "refused",
          decidedById: profile.id,
          decidedAt: new Date(),
        },
      });
      if (count === 0) return false;
      if (accept) {
        await db.lessonNote.update({
          where: { id: correction.noteId },
          data: {
            ...toColumns(after.data as SessionValues),
            version: { increment: 1 },
          },
        });
      }
      return true;
    });
    if (!decided) return { error: "forbidden" as const };
  } catch (error) {
    // Moved onto another session, or its sequence or lesson was deleted since.
    if (["P2002", "P2003"].includes((error as { code?: string }).code ?? "")) {
      return { error: "invalid" as const };
    }
    throw error;
  }
  await logAudit(
    profile,
    accept ? "accept_correction" : "refuse_correction",
    "lesson_note",
    correction.noteId,
    { reason: correction.reason }
  );
  return { ok: true as const };
}
