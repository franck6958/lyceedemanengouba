import "server-only";
import { randomUUID } from "crypto";
import { classKey, nameKey, phoneKey } from "@/lib/import-fields";
import { prisma } from "@/lib/prisma";
import { importStaffRowSchema, importStudentRowSchema } from "@/lib/validation/import";

type Note = { row: number; message: string };
export type ImportResult = {
  created: number;
  skipped: number;
  errors: Note[];
  warnings: Note[];
};

const MAX_ROWS = 2000;
/** Given to students whose file has no matricule. */
const MADE_UP = "IMP-";

const isUniqueViolation = (e: unknown) =>
  (e as { code?: string } | null)?.code === "P2002";

/** Runs `add` on each row; what it returns is why the row is refused. */
async function eachRow(
  rows: unknown[],
  add: (row: unknown, warn: (message: string) => void) => Promise<string | void>
): Promise<ImportResult> {
  const result: ImportResult = { created: 0, skipped: 0, errors: [], warnings: [] };
  if (!Array.isArray(rows) || rows.length === 0) return result;
  if (rows.length > MAX_ROWS) {
    result.errors.push({ row: 0, message: "too_many_rows" });
    return result;
  }
  for (const [i, row] of rows.entries()) {
    const refused = await add(row, (message) =>
      result.warnings.push({ row: i + 1, message })
    ).catch((e) => (e instanceof Error ? e.message : "error"));
    if (refused) {
      result.skipped++;
      result.errors.push({ row: i + 1, message: refused });
    } else {
      result.created++;
    }
  }
  return result;
}

/** Adds the staff who are not there yet; nobody is changed or removed. */
export async function importStaffRows(establishmentId: string, rows: unknown[]) {
  const known = await prisma.staff.findMany({
    where: { establishmentId },
    select: { lastName: true, firstName: true, phone: true, email: true },
  });
  return eachRow(rows, async (row) => {
    const parsed = importStaffRowSchema.safeParse(row);
    if (!parsed.success) return parsed.error.issues[0]?.message ?? "invalid";
    const { lastName, firstName, position, phone, email } = parsed.data;
    const name = nameKey(lastName, firstName);
    const [number, address] = [phoneKey(phone), email?.toLowerCase()];
    const same = known.some((s) => {
      if (address && s.email?.toLowerCase() === address) return true;
      if (nameKey(s.lastName, s.firstName) !== name) return false;
      // Two people of one name are told apart by their numbers.
      const theirs = phoneKey(s.phone);
      return !number || !theirs || number === theirs;
    });
    if (same) return `duplicate_person:${lastName} ${firstName}`;
    const data = { lastName, firstName, phone: phone || null, email: email || null };
    await prisma.staff.create({
      data: { establishmentId, position: position || "Enseignant", ...data },
    });
    known.push(data);
  });
}

/** Adds the students who are not there yet, in their class and with their
 *  guardian; nobody is changed or removed. */
export async function importStudentRows(establishmentId: string, rows: unknown[]) {
  const year = await prisma.schoolYear.findFirst({
    where: { establishmentId, isCurrent: true },
    select: { id: true },
  });
  const [classes, students, guardians] = await Promise.all([
    prisma.class.findMany({
      where: { schoolYearId: year?.id ?? "" },
      select: { id: true, name: true },
    }),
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

  const classIds = new Map<string, string[]>();
  for (const c of classes) {
    const key = classKey(c.name);
    classIds.set(key, [...(classIds.get(key) ?? []), c.id]);
  }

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

    const found = d.className ? (classIds.get(classKey(d.className)) ?? []) : [];
    if (d.className && found.length !== 1) {
      return `${found.length ? "class_ambiguous" : "class_not_found"}:${d.className}`;
    }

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
        if (year && found.length) {
          await tx.enrollment.create({
            data: { studentId: student.id, classId: found[0], schoolYearId: year.id },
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
