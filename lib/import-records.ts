import "server-only";
import { randomUUID } from "crypto";
import { classKey, nameKey, phoneKey, splitClasses, subjectKey } from "@/lib/import-fields";
import { prisma } from "@/lib/prisma";
import { importStaffRowSchema, importStudentRowSchema } from "@/lib/validation/import";

type Note = { row: number; message: string };
export type ImportResult = {
  created: number;
  /** Classes given to teachers, for a subject. */
  assigned: number;
  skipped: number;
  errors: Note[];
  warnings: Note[];
};

const MAX_ROWS = 2000;
/** Given to students whose file has no matricule. */
const MADE_UP = "IMP-";

const isUniqueViolation = (e: unknown) =>
  (e as { code?: string } | null)?.code === "P2002";

/** Runs `add` on each row. A string is why the row is refused; otherwise the
 *  row added someone, unless it says what else it did. */
async function eachRow(
  rows: unknown[],
  add: (row: unknown, warn: (message: string) => void) => Promise<string | void | { created: number; assigned: number }>
): Promise<ImportResult> {
  const result: ImportResult = { created: 0, assigned: 0, skipped: 0, errors: [], warnings: [] };
  if (!Array.isArray(rows) || rows.length === 0) return result;
  if (rows.length > MAX_ROWS) {
    result.errors.push({ row: 0, message: "too_many_rows" });
    return result;
  }
  for (const [i, row] of rows.entries()) {
    const done = await add(row, (message) =>
      result.warnings.push({ row: i + 1, message })
    ).catch((e) => (e instanceof Error ? e.message : "error"));
    if (typeof done === "string") {
      result.skipped++;
      result.errors.push({ row: i + 1, message: done });
    } else {
      result.created += done ? done.created : 1;
      result.assigned += done?.assigned ?? 0;
    }
  }
  return result;
}

/** The classes of the current year, by the key of their name. */
async function currentClasses(establishmentId: string) {
  const year = await prisma.schoolYear.findFirst({
    where: { establishmentId, isCurrent: true },
    select: { id: true },
  });
  const classes = await prisma.class.findMany({
    where: { schoolYearId: year?.id ?? "" },
    select: { id: true, name: true },
  });
  const ids = new Map<string, string[]>();
  for (const c of classes) {
    const key = classKey(c.name);
    ids.set(key, [...(ids.get(key) ?? []), c.id]);
  }
  /** The one class of that name, or why there is none. */
  const find = (name: string): { id?: string; refused?: string } => {
    const found = ids.get(classKey(name)) ?? [];
    return found.length === 1
      ? { id: found[0] }
      : { refused: `${found.length ? "class_ambiguous" : "class_not_found"}:${name}` };
  };
  return { year, find };
}

type Lesson = { subjectId: string; classId: string };

/** Finds what a teacher teaches from the names in the file. */
async function lessonFinder(establishmentId: string) {
  const [{ year, find }, subjects] = await Promise.all([
    currentClasses(establishmentId),
    prisma.subject.findMany({
      where: { establishmentId },
      select: {
        id: true, nameFr: true, nameEn: true,
        classSubjects: { select: { classId: true } },
      },
    }),
  ]);
  const keyed = subjects.map((s) => ({
    id: s.id,
    keys: [subjectKey(s.nameFr), subjectKey(s.nameEn)],
    classIds: new Set(s.classSubjects.map((c) => c.classId)),
  }));
  /** All the lessons of the row, or why it is refused as a whole. */
  const lessonsOf = (subject: string, classNames: string[]): Lesson[] | string => {
    const named = keyed.filter((s) => s.keys.includes(subjectKey(subject)));
    if (!named.length) return `subject_not_found:${subject}`;
    const lessons = new Map<string, Lesson>();
    for (const name of classNames) {
      const found = find(name);
      if (!found.id) return found.refused!;
      const classId = found.id;
      // Both sections have their own subject of that name: the class decides.
      const taught = named.filter((s) => s.classIds.has(classId));
      if (taught.length !== 1) return `subject_not_in_class:${subject} — ${name}`;
      lessons.set(classId, { subjectId: taught[0].id, classId });
    }
    return [...lessons.values()];
  };
  return { year, lessonsOf };
}

/** Adds the staff who are not there yet, and the classes they teach. Someone
 *  already there only receives the classes they lack; nobody is changed, and
 *  nothing is removed. */
export async function importStaffRows(establishmentId: string, rows: unknown[]) {
  const [known, { year, lessonsOf }] = await Promise.all([
    prisma.staff.findMany({
      where: { establishmentId },
      select: { id: true, lastName: true, firstName: true, phone: true, email: true },
    }),
    lessonFinder(establishmentId),
  ]);
  const assignments = await prisma.staffAssignment.findMany({
    where: { class: { schoolYearId: year?.id ?? "" } },
  });
  const lessonKey = (l: Lesson) => `${l.subjectId} ${l.classId}`;
  const teachers = new Map<string, Set<string>>();
  const remember = (l: Lesson, staffId: string) =>
    teachers.set(lessonKey(l), (teachers.get(lessonKey(l)) ?? new Set()).add(staffId));
  for (const a of assignments) remember(a, a.staffId);

  return eachRow(rows, async (row, warn) => {
    const parsed = importStaffRowSchema.safeParse(row);
    if (!parsed.success) return parsed.error.issues[0]?.message ?? "invalid";
    const { lastName, firstName, position, phone, email } = parsed.data;
    const name = nameKey(lastName, firstName);
    const [number, address] = [phoneKey(phone), email?.toLowerCase()];
    const same = known.filter((s) => {
      if (address && s.email?.toLowerCase() === address) return true;
      if (nameKey(s.lastName, s.firstName) !== name) return false;
      // Two people of one name are told apart by their numbers.
      const theirs = phoneKey(s.phone);
      return !number || !theirs || number === theirs;
    });
    const duplicate = `duplicate_person:${lastName} ${firstName}`;
    const { subjectName, classNames } = parsed.data;
    if (same.length && !subjectName) return duplicate;

    const lessons = subjectName ? lessonsOf(subjectName, splitClasses(classNames)) : [];
    if (typeof lessons === "string") return lessons;

    let staffId: string;
    let missing = lessons;
    if (same.length) {
      const sure = same.filter(
        (s) =>
          (address && s.email?.toLowerCase() === address) ||
          (number && phoneKey(s.phone) === number)
      );
      const [person, ...others] = sure.length ? sure : same;
      // Classes are only given to someone who can be nobody else.
      if (
        others.length ||
        nameKey(person.lastName, person.firstName) !== name ||
        (!sure.length && address && person.email)
      ) {
        return duplicate;
      }
      staffId = person.id;
      missing = lessons.filter((l) => !teachers.get(lessonKey(l))?.has(staffId));
      if (!missing.length) return duplicate;
      await prisma.staffAssignment.createMany({
        data: missing.map((l) => ({ staffId, ...l })),
        skipDuplicates: true,
      });
    } else {
      const data = { lastName, firstName, phone: phone || null, email: email || null };
      const person = await prisma.staff.create({
        data: {
          establishmentId,
          position: position || "Enseignant",
          ...data,
          assignments: { create: missing },
        },
      });
      staffId = person.id;
      known.push({ id: staffId, ...data });
    }
    const shared = missing.filter((l) => teachers.has(lessonKey(l))).length;
    if (shared) warn(`already_taught:${shared}`);
    for (const l of missing) remember(l, staffId);
    return { created: same.length ? 0 : 1, assigned: missing.length };
  });
}

/** Adds the students who are not there yet, in their class and with their
 *  guardian; nobody is changed or removed. */
export async function importStudentRows(establishmentId: string, rows: unknown[]) {
  const [{ year, find }, students, guardians] = await Promise.all([
    currentClasses(establishmentId),
    prisma.student.findMany({
      where: { establishmentId },
      select: { matricule: true, lastName: true, firstName: true, dob: true },
    }),
    prisma.guardian.findMany({
      where: { establishmentId, phone: { not: null } },
      select: { id: true, lastName: true, firstName: true, phone: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  type Known = { matricule: string; dob: string };
  const matricules = new Set(students.map((s) => s.matricule));
  const byName = new Map<string, Known[]>();
  const remember = (name: string, known: Known) => {
    matricules.add(known.matricule);
    byName.set(name, [...(byName.get(name) ?? []), known]);
  };
  for (const s of students) {
    remember(nameKey(s.lastName, s.firstName), {
      matricule: s.matricule,
      dob: s.dob?.toISOString().slice(0, 10) ?? "",
    });
  }

  /** Brothers and sisters share a guardian: same name and same number. Without
   *  a number, two people of one name cannot be told apart. */
  const guardianKey = (name: string, phone?: string | null) =>
    phoneKey(phone) && `${phoneKey(phone)} ${name}`;
  const guardianIds = new Map<string, string>();
  for (const g of guardians) {
    const key = guardianKey(nameKey(g.lastName, g.firstName), g.phone);
    if (key && !guardianIds.has(key)) guardianIds.set(key, g.id);
  }

  return eachRow(rows, async (row, warn) => {
    const parsed = importStudentRowSchema.safeParse(row);
    if (!parsed.success) return parsed.error.issues[0]?.message ?? "invalid";
    const d = parsed.data;

    if (d.matricule && matricules.has(d.matricule)) {
      return `duplicate_matricule:${d.matricule}`;
    }
    const name = nameKey(d.lastName, d.firstName);
    const same = byName.get(name)?.some((s) => {
      // Two real matricules are two students, even with one name.
      if (d.matricule && !s.matricule.startsWith(MADE_UP)) return false;
      return !d.dob || !s.dob || d.dob === s.dob;
    });
    if (same) return `duplicate_person:${d.lastName} ${d.firstName}`;

    const found: ReturnType<typeof find> = d.className ? find(d.className) : {};
    if (found.refused) return found.refused;
    const classId = found.id;

    const matricule =
      d.matricule || `${MADE_UP}${randomUUID().slice(0, 8).toUpperCase()}`;
    const key = d.guardianName && guardianKey(nameKey(d.guardianName), d.guardianPhone);
    let guardianId = key ? guardianIds.get(key) : undefined;
    try {
      await prisma.$transaction(async (tx) => {
        const student = await tx.student.create({
          data: {
            establishmentId,
            matricule,
            lastName: d.lastName,
            firstName: d.firstName,
            gender: d.gender || null,
            dob: d.dob ? new Date(d.dob) : null,
            pob: d.pob || null,
            address: d.address || null,
            fatherName: d.fatherName || null,
            motherName: d.motherName || null,
          },
        });
        if (year && classId) {
          await tx.enrollment.create({
            data: { studentId: student.id, classId, schoolYearId: year.id },
          });
        }
        if (!d.guardianName) return;
        if (!guardianId) {
          const [lastName, ...rest] = d.guardianName.split(/\s+/);
          const guardian = await tx.guardian.create({
            data: {
              establishmentId,
              lastName,
              firstName: rest.join(" ") || lastName,
              phone: d.guardianPhone || null,
            },
          });
          guardianId = guardian.id;
        }
        await tx.studentGuardian.create({
          data: {
            studentId: student.id,
            guardianId,
            relationship: d.guardianRelationship || "Tuteur",
            isPrimary: true,
          },
        });
      });
    } catch (e) {
      if (isUniqueViolation(e)) return `duplicate_matricule:${matricule}`;
      throw e;
    }
    // Only once saved: a row that failed left nothing behind.
    remember(name, { matricule, dob: d.dob ?? "" });
    if (key && guardianId) guardianIds.set(key, guardianId);
    if (!d.className) warn("no_class");
  });
}
