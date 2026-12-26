"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logAudit } from "@/lib/audit";
import { requireActionProfile } from "@/lib/auth/session";
import { Prisma } from "@/lib/generated/prisma/client";
import { getActor } from "@/lib/lesson-book/actor";
import {
  canManageSettings,
  canManageSyllabus,
  LESSON_BOOK_ROLES,
} from "@/lib/lesson-book/rules";
import { importSyllabus } from "@/lib/lesson-book/syllabus";
import { prisma } from "@/lib/prisma";
import {
  type InspectorValues,
  inspectorSchema,
  sequenceDatesSchema,
  type SettingsValues,
  settingsSchema,
  type SyllabusImport,
  syllabusImportSchema,
} from "@/lib/validation/lesson-book";

const INVALID = { error: "invalid" as const };
const FORBIDDEN = { error: "forbidden" as const };
const done = () => {
  revalidatePath("/", "layout");
  return { ok: true as const };
};

/** The principal and the super administrator: rules, duties, inspectors. */
async function manager() {
  const profile = await requireActionProfile(...LESSON_BOOK_ROLES);
  return canManageSettings(await getActor(profile)) ? profile : null;
}

export async function saveSettings(values: SettingsValues) {
  const profile = await manager();
  if (!profile) return FORBIDDEN;
  const parsed = settingsSchema.safeParse(values);
  if (!parsed.success) return INVALID;
  const data = {
    ...parsed.data,
    trackedFrom: new Date(parsed.data.trackedFrom),
  };
  const { establishmentId } = profile;
  await prisma.lessonBookSettings.upsert({
    where: { establishmentId },
    create: { establishmentId, ...data },
    update: data,
  });
  await logAudit(profile, "update", "lesson_book_settings", establishmentId, parsed.data);
  return done();
}

export async function saveSequenceDates(
  rows: { sequenceId: string; startsOn: string; endsOn: string }[]
) {
  const profile = await manager();
  if (!profile) return FORBIDDEN;
  const parsed = z.array(sequenceDatesSchema).max(60).safeParse(rows);
  if (!parsed.success) return INVALID;
  const known = await prisma.sequence.findMany({
    where: {
      id: { in: parsed.data.map((r) => r.sequenceId) },
      term: { schoolYear: { establishmentId: profile.establishmentId } },
    },
    select: { id: true, term: { select: { sectionId: true } } },
  });
  if (known.length !== parsed.data.length) return INVALID;
  // Two sequences of a section must not share a day.
  const section = new Map(known.map((s) => [s.id, s.term.sectionId]));
  const dated = parsed.data.filter((r) => r.startsOn);
  const overlap = dated.some((a, i) =>
    dated
      .slice(i + 1)
      .some(
        (b) =>
          section.get(a.sequenceId) === section.get(b.sequenceId) &&
          a.startsOn <= b.endsOn &&
          b.startsOn <= a.endsOn
      )
  );
  if (overlap) return { error: "overlap" as const };
  await prisma.$transaction(
    parsed.data.map((r) =>
      prisma.sequence.update({
        where: { id: r.sequenceId },
        data: {
          startsOn: r.startsOn ? new Date(r.startsOn) : null,
          endsOn: r.endsOn ? new Date(r.endsOn) : null,
        },
      })
    )
  );
  await logAudit(profile, "update", "sequence_dates", profile.establishmentId, {
    count: parsed.data.length,
  });
  return done();
}

export async function setLead(staffId: string, subjectId: string, on: boolean) {
  const profile = await manager();
  if (!profile) return FORBIDDEN;
  const { establishmentId } = profile;
  const [staff, subject] = await Promise.all([
    prisma.staff.count({ where: { id: staffId, establishmentId } }),
    prisma.subject.count({ where: { id: subjectId, establishmentId } }),
  ]);
  if (!staff || !subject) return INVALID;
  const key = { staffId, subjectId };
  if (on) {
    await prisma.subjectLead.upsert({
      where: { staffId_subjectId: key },
      create: key,
      update: {},
    });
  } else await prisma.subjectLead.deleteMany({ where: key });
  await logAudit(profile, on ? "assign" : "unassign", "subject_lead", subjectId, key);
  return done();
}

export async function inviteInspector(values: InspectorValues) {
  const profile = await manager();
  if (!profile) return FORBIDDEN;
  const parsed = inspectorSchema.safeParse(values);
  if (!parsed.success) {
    return parsed.error.issues.some((i) => i.path[0] === "password")
      ? { error: "password" as const }
      : INVALID;
  }
  const v = parsed.data;
  try {
    const user = await prisma.user.create({
      data: {
        establishmentId: profile.establishmentId,
        email: v.email,
        displayName: v.name,
        passwordHash: await bcrypt.hash(v.password, 12),
        role: "inspecteur",
        inspectorAccess: {
          create: {
            startsOn: new Date(v.startsOn),
            endsOn: v.endsOn ? new Date(v.endsOn) : null,
            grantedById: profile.id,
          },
        },
      },
    });
    await logAudit(profile, "create", "inspector_access", user.id, {
      startsOn: v.startsOn,
      endsOn: v.endsOn || null,
    });
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002"
    ) {
      return { error: "emailTaken" as const };
    }
    throw e;
  }
  return done();
}

/** New last day, or none when empty; null closes the access at once. The
 *  account stays, so that the journal still says who read. */
export async function setInspectorEnd(userId: string, endsOn: string | null) {
  const profile = await manager();
  if (!profile) return FORBIDDEN;
  if (endsOn && !z.iso.date().safeParse(endsOn).success) return INVALID;
  const user = await prisma.user.findFirst({
    where: {
      id: userId,
      role: "inspecteur",
      establishmentId: profile.establishmentId,
    },
    include: { inspectorAccess: true },
  });
  if (!user) return INVALID;
  if (endsOn === null) {
    await prisma.inspectorAccess.deleteMany({ where: { userId } });
  } else {
    const end = endsOn ? new Date(endsOn) : null;
    const start = user.inspectorAccess?.startsOn ?? new Date();
    if (end && end < start && user.inspectorAccess) return INVALID;
    await prisma.inspectorAccess.upsert({
      where: { userId },
      create: { userId, startsOn: start, endsOn: end, grantedById: profile.id },
      update: { endsOn: end, grantedById: profile.id },
    });
  }
  await logAudit(profile, endsOn === null ? "revoke" : "extend", "inspector_access", userId, {
    endsOn: endsOn || null,
  });
  return done();
}

export async function saveSyllabus(values: SyllabusImport) {
  const profile = await requireActionProfile(...LESSON_BOOK_ROLES);
  const parsed = syllabusImportSchema.safeParse(values);
  if (!parsed.success) return INVALID;
  if (!canManageSyllabus(await getActor(profile), parsed.data.subjectId)) {
    return FORBIDDEN;
  }
  const result = await importSyllabus(profile, parsed.data);
  if ("ok" in result) done();
  return result;
}

/** Someone who knows the official text says this is it. */
export async function validateSyllabus(id: string, validated: boolean) {
  const profile = await requireActionProfile(...LESSON_BOOK_ROLES);
  const syllabus = await prisma.syllabus.findFirst({
    where: { id, establishmentId: profile.establishmentId },
  });
  if (!syllabus) return INVALID;
  if (!canManageSyllabus(await getActor(profile), syllabus.subjectId)) {
    return FORBIDDEN;
  }
  await prisma.syllabus.update({
    where: { id },
    data: { validatedAt: validated ? new Date() : null },
  });
  await logAudit(profile, validated ? "validate" : "unvalidate", "syllabus", id);
  return done();
}
