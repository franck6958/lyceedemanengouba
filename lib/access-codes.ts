import "server-only";
import { createHmac } from "crypto";
import bcrypt from "bcryptjs";
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  normalizeCode,
  phoneKey,
  type AccessKind,
} from "@/lib/access-code-format";
import { mapCreateError, RELATIONSHIP_LABELS } from "@/lib/accounts";
import { sameHash } from "@/lib/auth/keyed-hash";
import type { SessionProfile } from "@/lib/auth/session";
import type { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { COUNCIL_ROLES } from "@/lib/roles";
import type {
  ParentAccessValues,
  PupilAccessValues,
} from "@/lib/validation/access-code";

/*
 * Codes that open the account of a pupil or of a parent without the
 * administration: printed on coupons, or given again by the main teacher and,
 * for their own child, by a parent.
 */

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

type Db = Prisma.TransactionClient;
type TaughtClass = { mainTeacherId: string | null };

/** This year's pupils only: a code is worth nothing once they have left. */
const ENROLLED = {
  schoolYear: { isCurrent: true },
  status: { in: ["active", "repeating"] },
} satisfies Prisma.EnrollmentWhereInput;

/** 40 bits, against a lock after five wrong tries. Changing AUTH_SECRET makes
 *  every coupon already printed worthless. */
export function codeOf(studentId: string, kind: AccessKind, version: number) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  const bytes = createHmac("sha256", secret)
    .update(["access-code", studentId, kind, version].join("\n"))
    .digest();
  // 256 is a multiple of 32: every letter is as likely as the others.
  return Array.from(
    bytes.subarray(0, CODE_LENGTH),
    (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]
  ).join("");
}

// ---------------------------------------------------------------------------
// Giving codes
// ---------------------------------------------------------------------------

/** The administration and the censeur for every class, a teacher for the class
 *  they are the main teacher of. */
export const canGiveCodes = (profile: SessionProfile, klass: TaughtClass) =>
  COUNCIL_ROLES.includes(profile.role) ||
  (profile.role === "enseignant" &&
    profile.staffId !== null &&
    klass.mainTeacherId === profile.staffId);

export async function getCodeClasses(profile: SessionProfile) {
  const classes = await prisma.class.findMany({
    where: {
      establishmentId: profile.establishmentId,
      schoolYear: { isCurrent: true },
    },
    select: {
      id: true,
      name: true,
      level: true,
      mainTeacherId: true,
      section: { select: { code: true } },
    },
    orderBy: { name: "asc" },
  });
  return classes.filter((klass) => canGiveCodes(profile, klass));
}

const pupilSelect = {
  class: { select: { name: true, section: { select: { code: true } } } },
  schoolYear: { select: { label: true } },
  student: {
    select: {
      id: true,
      matricule: true,
      firstName: true,
      lastName: true,
      establishment: { select: { name: true } },
      userLink: { select: { id: true } },
      guardians: {
        select: { guardian: { select: { userLink: { select: { id: true } } } } },
      },
      accessCodes: true,
    },
  },
} satisfies Prisma.EnrollmentSelect;

const findPupils = (classIds: string[]) =>
  prisma.enrollment.findMany({
    where: { ...ENROLLED, classId: { in: classIds } },
    select: pupilSelect,
    orderBy: [
      { class: { name: "asc" } },
      { student: { lastName: "asc" } },
      { student: { firstName: "asc" } },
    ],
  });

type FoundPupil = Awaited<ReturnType<typeof findPupils>>[number]["student"];

const hasAccount = (student: FoundPupil, kind: AccessKind) =>
  kind === "pupil"
    ? student.userLink !== null
    : student.guardians.some((g) => g.guardian.userLink !== null);

/** open: an account exists, even if a new code was given since. given: a code
 *  waits to be used. none: no code. */
function statusOf(student: FoundPupil, kind: AccessKind) {
  if (hasAccount(student, kind)) return "open" as const;
  const code = student.accessCodes.find((c) => c.kind === kind);
  return code && !code.usedAt ? ("given" as const) : ("none" as const);
}

export type CodeRow = {
  studentId: string;
  name: string;
  matricule: string;
  pupil: "open" | "given" | "none";
  parent: "open" | "given" | "none";
};

export async function getClassCodeRows(classId: string): Promise<CodeRow[]> {
  return (await findPupils([classId])).map(({ student }) => ({
    studentId: student.id,
    name: `${student.lastName} ${student.firstName}`,
    matricule: student.matricule,
    pupil: statusOf(student, "pupil"),
    parent: statusOf(student, "parent"),
  }));
}

export type Coupon = {
  kind: AccessKind;
  lang: "fr" | "en";
  school: string;
  year: string;
  className: string;
  lastName: string;
  firstName: string;
  matricule: string;
  code: string;
};

/**
 * Coupons to hand out, for those who still need one. Printing again gives the
 * same codes: a sheet lost by the printer changes nothing for coupons already
 * in the pupils' hands. Access must be checked by the caller.
 */
export async function takeCoupons(
  classIds: string[],
  kind: AccessKind
): Promise<Coupon[]> {
  const waiting = (await findPupils(classIds)).filter(
    // Whoever has an account, opened by code or accepted by hand, needs none.
    ({ student }) => statusOf(student, kind) !== "open"
  );
  // Used, but its account has been deleted since: it takes another code.
  const spent = waiting.filter(({ student }) =>
    student.accessCodes.some((c) => c.kind === kind && c.usedAt)
  );
  await prisma.$transaction([
    prisma.accessCode.createMany({
      data: waiting.map(({ student }) => ({ studentId: student.id, kind })),
      skipDuplicates: true,
    }),
    prisma.accessCode.updateMany({
      where: {
        kind,
        studentId: { in: spent.map(({ student }) => student.id) },
        usedAt: { not: null },
      },
      data: nextCode(),
    }),
  ]);
  const versions = new Map(
    (
      await prisma.accessCode.findMany({
        where: { kind, studentId: { in: waiting.map((w) => w.student.id) } },
        select: { studentId: true, version: true },
      })
    ).map((c) => [c.studentId, c.version])
  );
  return waiting.map(({ student, class: klass, schoolYear }) => ({
    kind,
    lang: klass.section.code === "EN" ? "en" : "fr",
    school: student.establishment.name,
    year: schoolYear.label,
    className: klass.name,
    lastName: student.lastName,
    firstName: student.firstName,
    matricule: student.matricule,
    code: codeOf(student.id, kind, versions.get(student.id)!),
  }));
}

const nextCode = () => ({
  version: { increment: 1 },
  issuedAt: new Date(),
  usedAt: null,
  attempts: 0,
  lockedUntil: null,
});

/** A new code; the previous one stops working. */
export async function renewCode(studentId: string, kind: AccessKind) {
  const { version } = await prisma.accessCode.upsert({
    where: { studentId_kind: { studentId, kind } },
    create: { studentId, kind },
    update: nextCode(),
    select: { version: true },
  });
  return codeOf(studentId, kind, version);
}

/** The pupil, if the user may give them a code of that kind. */
export async function findPupilForCode(
  profile: SessionProfile,
  studentId: string,
  kind: AccessKind
) {
  const enrollment = await prisma.enrollment.findFirst({
    where: {
      ...ENROLLED,
      studentId,
      student: { establishmentId: profile.establishmentId },
    },
    select: {
      class: { select: { mainTeacherId: true } },
      student: {
        select: {
          id: true,
          matricule: true,
          guardians: { select: { guardianId: true } },
        },
      },
    },
  });
  if (!enrollment) return null;
  const { student } = enrollment;
  const allowed =
    profile.role === "parent"
      ? // For their child, never for another parent.
        kind === "pupil" &&
        profile.guardianId !== null &&
        student.guardians.some((g) => g.guardianId === profile.guardianId)
      : canGiveCodes(profile, enrollment.class);
  return allowed ? student : null;
}

// ---------------------------------------------------------------------------
// Using them
// ---------------------------------------------------------------------------

class CodeError extends Error {
  constructor(
    readonly reason:
      | "code"
      | "used"
      | "closed"
      | "phone_known"
      | "phone_taken"
      | "already_linked"
  ) {
    super(reason);
  }
}

/** The pupil behind a right code that has not been used. The same answer for a
 *  wrong code, an unknown matricule and a locked code. */
async function checkCode(matricule: string, kind: AccessKind, typed: string) {
  const found = await prisma.accessCode.findFirst({
    where: {
      kind,
      student: {
        matricule: { equals: matricule.trim(), mode: "insensitive" },
        enrollments: { some: ENROLLED },
      },
    },
    select: { studentId: true },
  });
  if (!found) throw new CodeError("code");
  const { studentId } = found;
  // Counted before comparing, so that parallel guesses can't exceed the limit.
  const { count } = await prisma.accessCode.updateMany({
    where: {
      studentId,
      kind,
      OR: [{ lockedUntil: null }, { lockedUntil: { lt: new Date() } }],
    },
    data: { attempts: { increment: 1 }, lockedUntil: null },
  });
  if (count === 0) throw new CodeError("code");
  const code = await prisma.accessCode.findUniqueOrThrow({
    where: { studentId_kind: { studentId, kind } },
    include: { student: { select: { establishmentId: true, matricule: true } } },
  });
  const right =
    code.attempts <= MAX_ATTEMPTS &&
    sameHash(codeOf(studentId, kind, code.version), normalizeCode(typed));
  if (!right) {
    if (code.attempts >= MAX_ATTEMPTS) {
      await prisma.accessCode.update({
        where: { studentId_kind: { studentId, kind } },
        data: {
          attempts: 0,
          lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000),
        },
      });
    }
    throw new CodeError("code");
  }
  await prisma.accessCode.update({
    where: { studentId_kind: { studentId, kind } },
    data: { attempts: 0 },
  });
  if (code.usedAt) throw new CodeError("used");
  return {
    studentId,
    version: code.version,
    matricule: code.student.matricule,
    establishmentId: code.student.establishmentId,
  };
}

/** Fails for the second of two simultaneous uses. */
async function spend(
  db: Db,
  claim: { studentId: string; version: number },
  kind: AccessKind
) {
  const { count } = await db.accessCode.updateMany({
    where: {
      studentId: claim.studentId,
      kind,
      version: claim.version,
      usedAt: null,
    },
    data: { usedAt: new Date() },
  });
  if (count === 0) throw new CodeError("used");
}

/** What to say of a failure; anything unexpected goes on up. */
function reasonOf(error: unknown) {
  if (error instanceof CodeError) return error.reason;
  const taken = mapCreateError(error);
  if (taken === "email_taken") return "email_taken" as const;
  // Someone was faster with the same number, or the same record.
  if (taken !== "unknown" || JSON.stringify(error).includes("P2002")) {
    return "phone_taken" as const;
  }
  throw error;
}

const record = (
  db: Db,
  user: { id: string; establishmentId: string },
  action: string,
  studentId: string
) =>
  db.auditLog.create({
    data: {
      establishmentId: user.establishmentId,
      actorUserId: user.id,
      action,
      entityType: "user_account",
      entityId: user.id,
      metadata: { by: "access_code", student: studentId },
    },
  });

/** Opens the pupil's account, or gives it a new password if it is open: a new
 *  code is how a forgotten password is replaced. */
export async function openPupilAccount(
  values: PupilAccessValues,
  locale: string
) {
  try {
    const claim = await checkCode(values.matricule, "pupil", values.code);
    const passwordHash = await bcrypt.hash(values.password, 12);
    const email = values.email?.toLowerCase() || null;
    await prisma.$transaction(async (db) => {
      await spend(db, claim, "pupil");
      const existing = await db.user.findUnique({
        where: { studentId: claim.studentId },
        select: { id: true, disabledAt: true },
      });
      // Closed by the school: a code does not open it again.
      if (existing?.disabledAt) throw new CodeError("closed");
      const user = existing
        ? await db.user.update({
            where: { id: existing.id },
            data: {
              passwordHash,
              failedLoginAttempts: 0,
              lockedUntil: null,
              ...(email && { email }),
            },
          })
        : await db.user.create({
            data: {
              establishmentId: claim.establishmentId,
              role: "eleve",
              studentId: claim.studentId,
              email,
              passwordHash,
              preferredLocale: locale,
            },
          });
      await record(db, user, existing ? "reset_password" : "open", claim.studentId);
    });
    return { signInName: claim.matricule };
  } catch (error) {
    return { error: reasonOf(error) };
  }
}

/** The relationship as the school's records write it. */
const relationshipLabel = (key: string, locale: string) => {
  const label = RELATIONSHIP_LABELS[key] ?? RELATIONSHIP_LABELS.guardian;
  return locale === "en" ? label.en : label.fr;
};

async function linkChild(
  db: Db,
  studentId: string,
  guardianId: string,
  relationship: string
) {
  const isPrimary = (await db.studentGuardian.count({ where: { studentId } })) === 0;
  await db.studentGuardian.upsert({
    where: { studentId_guardianId: { studentId, guardianId } },
    create: { studentId, guardianId, relationship, isPrimary },
    update: {},
  });
}

/**
 * Opens a parent's account, linked to the child. With `replace`, gives a new
 * password to the account that already has this number, if it is that of a
 * parent of this child.
 */
export async function openParentAccount(
  values: ParentAccessValues,
  locale: string
) {
  const phone = phoneKey(values.phone);
  if (!phone) return { error: "invalid" as const };
  try {
    const claim = await checkCode(values.matricule, "parent", values.code);
    const passwordHash = await bcrypt.hash(values.password, 12);
    const email = values.email?.toLowerCase() || null;
    await prisma.$transaction(async (db) => {
      await spend(db, claim, "parent");
      // The records the school already has of this child's parents.
      const parents = (
        await db.studentGuardian.findMany({
          where: { studentId: claim.studentId },
          select: {
            guardian: {
              select: {
                id: true,
                phone: true,
                userLink: { select: { id: true, phone: true, disabledAt: true } },
              },
            },
          },
        })
      ).map((link) => link.guardian);
      // An account accepted by the administration has its number on the record.
      const known =
        parents.find((p) => p.userLink?.phone === phone)?.userLink ??
        parents.find((p) => p.userLink && phoneKey(p.phone) === phone)?.userLink;
      if (!known && (await db.user.count({ where: { phone } })) > 0) {
        throw new CodeError("phone_taken");
      }
      if (known) {
        if (known.disabledAt) throw new CodeError("closed");
        // Never without asking: it may be the other parent's account.
        if (!values.replace) throw new CodeError("phone_known");
        const user = await db.user.update({
          where: { id: known.id },
          data: { passwordHash, phone, failedLoginAttempts: 0, lockedUntil: null },
        });
        await record(db, user, "reset_password", claim.studentId);
        return;
      }
      // Recognised by its number, their record may name brothers and sisters too.
      const guardianId =
        parents.find((p) => !p.userLink && phoneKey(p.phone) === phone)?.id ??
        (
          await db.guardian.create({
            data: {
              establishmentId: claim.establishmentId,
              firstName: values.first_name,
              lastName: values.last_name,
              phone: values.phone,
              email,
            },
          })
        ).id;
      await linkChild(
        db,
        claim.studentId,
        guardianId,
        relationshipLabel(values.relationship, locale)
      );
      const user = await db.user.create({
        data: {
          establishmentId: claim.establishmentId,
          role: "parent",
          guardianId,
          phone,
          email,
          passwordHash,
          preferredLocale: locale,
        },
      });
      await record(db, user, "open", claim.studentId);
    });
    return { signInName: phone };
  } catch (error) {
    return { error: reasonOf(error) };
  }
}

/** Another child for a parent who already has an account. */
export async function addChildWithCode(
  profile: SessionProfile & { guardianId: string },
  matricule: string,
  code: string
) {
  try {
    const claim = await checkCode(matricule, "parent", code);
    if (claim.establishmentId !== profile.establishmentId) {
      throw new CodeError("code");
    }
    await prisma.$transaction(async (db) => {
      const links = await db.studentGuardian.findMany({
        where: { guardianId: profile.guardianId },
        select: { studentId: true, relationship: true },
      });
      // Leaves the code for the other parent.
      if (links.some((l) => l.studentId === claim.studentId)) {
        throw new CodeError("already_linked");
      }
      await spend(db, claim, "parent");
      await linkChild(
        db,
        claim.studentId,
        profile.guardianId,
        links[0]?.relationship ??
          relationshipLabel("guardian", profile.preferredLocale)
      );
      await record(db, profile, "add_child", claim.studentId);
    });
    return { success: true as const };
  } catch (error) {
    return { error: reasonOf(error) };
  }
}

// ---------------------------------------------------------------------------
// Signing in without an e-mail
// ---------------------------------------------------------------------------

/** The account of a matricule or of a parent's phone number. */
export async function findAccountWithoutEmail(name: string) {
  const pupil = await prisma.user.findFirst({
    where: {
      role: "eleve",
      student: { matricule: { equals: name.trim(), mode: "insensitive" } },
    },
  });
  if (pupil) return pupil;
  const phone = /^[+\d\s().-]+$/.test(name) ? phoneKey(name) : null;
  return phone ? prisma.user.findUnique({ where: { phone } }) : null;
}

/** What an account signs in with. */
export async function signInNameOf(user: {
  email: string | null;
  phone: string | null;
  studentId: string | null;
}) {
  if (user.email) return user.email;
  if (user.phone) return user.phone;
  if (!user.studentId) return null;
  const student = await prisma.student.findUnique({
    where: { id: user.studentId },
    select: { matricule: true },
  });
  return student?.matricule ?? null;
}
