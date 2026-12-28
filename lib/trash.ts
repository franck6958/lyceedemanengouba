import "server-only";
import { canManageRole } from "@/lib/accounts";
import { schoolToday } from "@/lib/attendance";
import type { SessionProfile } from "@/lib/auth/session";
import type { Prisma, TrashKind } from "@/lib/generated/prisma/client";
import { localName } from "@/lib/names";
import { prisma } from "@/lib/prisma";
import { ADMIN_ROLES, CALENDAR_ROLES } from "@/lib/roles";
import { findLessonConflict } from "@/lib/timetable";
import { nameSelect, userDisplayName } from "@/lib/user-name";

/*
 * The trash. A deleted item really leaves its tables, so that no list, total or
 * report card can forget to leave it out; everything the database deletes with
 * it is first copied to TrashRow, following the foreign keys. Restoring puts
 * the same rows back.
 */

type Tx = Prisma.TransactionClient;

/** After that, an item is erased for good (unless it is marked "keep"). */
export const TRASH_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;

const ROOT_TABLE: Record<TrashKind, string> = {
  student: "Student",
  user: "User",
  announcement: "Announcement",
  lesson_note: "LessonNote",
  lesson: "Lesson",
  school_event: "SchoolEvent",
  holiday: "Holiday",
  fee_installment: "FeeInstallment",
  course: "Course",
  exam: "Exam",
};

/** Checked once the row is locked: a session signed meanwhile stays. */
const ROOT_CONDITION: Partial<Record<TrashKind, string>> = {
  lesson_note: `AND "status" = 'draft'`,
};

/** Secrets and devices: of no use to an account that comes back. */
const NOT_SAVED = new Set(["PasswordReset", "PushSubscription"]);

/** A photo or a long conversation can take a moment to copy. */
const SLOW = { maxWait: 10_000, timeout: 60_000 };

// ---------------------------------------------------------------------------
// The tables and their references, as the database knows them
// ---------------------------------------------------------------------------

type Table = {
  /** Column → type */
  columns: Record<string, string>;
  key: string[];
};
type Reference = {
  child: string;
  column: string;
  parent: string;
  parentColumn: string;
  /** What happens to the child row: c = deleted too, n = reference emptied. */
  onDelete: string;
};

const q = (name: string) => `"${name.replaceAll('"', '""')}"`;
const lit = (text: string) => `'${text.replaceAll("'", "''")}'`;

async function readModel(tx: Tx) {
  const columns = await tx.$queryRaw<
    { table: string; column: string; type: string; key: number | null }[]
  >`
    SELECT c.relname AS "table", a.attname AS "column",
           format_type(a.atttypid, a.atttypmod) AS "type",
           array_position(i.indkey::int2[], a.attnum) AS "key"
    FROM pg_class c
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
    LEFT JOIN pg_index i ON i.indrelid = c.oid AND i.indisprimary
    WHERE c.relnamespace = current_schema()::regnamespace AND c.relkind = 'r'
    ORDER BY c.relname, a.attnum`;
  const references = await tx.$queryRaw<Reference[]>`
    SELECT c.relname AS "child", a.attname AS "column", p.relname AS "parent",
           b.attname AS "parentColumn", f.confdeltype::text AS "onDelete"
    FROM pg_constraint f
    JOIN pg_class c ON c.oid = f.conrelid
    JOIN pg_class p ON p.oid = f.confrelid
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = f.conkey[1]
    JOIN pg_attribute b ON b.attrelid = p.oid AND b.attnum = f.confkey[1]
    WHERE f.contype = 'f' AND c.relnamespace = current_schema()::regnamespace`;
  const tables = new Map<string, Table>();
  for (const { table, column, type, key } of columns) {
    let known = tables.get(table);
    if (!known) tables.set(table, (known = { columns: {}, key: [] }));
    known.columns[column] = type;
    if (key !== null) known.key.push(column);
  }
  return { tables, references };
}

type Model = Awaited<ReturnType<typeof readModel>>;

/** The primary key of row `alias`, written as in TrashRow.key. */
const keyOf = (table: Table, alias: string) =>
  `jsonb_build_object(${table.key
    .map((column) => `${lit(column)}, ${alias}.${q(column)}`)
    .join(", ")})::text`;

/** Joins a live row to its TrashRow, in a way that uses the primary key. */
const matchesKey = (table: Table, alias: string, row: string) =>
  table.key
    .map(
      (column) =>
        `${alias}.${q(column)} = (${row}."key"::jsonb ->> ${lit(column)})::${table.columns[column]}`
    )
    .join(" AND ");

// ---------------------------------------------------------------------------
// Delete
// ---------------------------------------------------------------------------

type NewItem = Pick<
  Prisma.TrashItemUncheckedCreateInput,
  "kind" | "entityId" | "title" | "detail" | "role"
>;

/** Copies the item and all that goes with it, then deletes it. `also` runs in
 *  the same transaction. */
async function moveToTrash(
  profile: SessionProfile,
  item: NewItem,
  also?: (tx: Tx) => Promise<unknown>
) {
  const by = await prisma.user.findUnique({
    where: { id: profile.id },
    select: nameSelect,
  });
  return prisma.$transaction(async (tx) => {
    const root = q(ROOT_TABLE[item.kind]);
    // Locked first: nothing can be added to it while it is being copied.
    const found = await tx.$queryRawUnsafe<unknown[]>(
      `SELECT "id" FROM ${root} WHERE "id" = $1 AND "establishmentId" = $2 ${ROOT_CONDITION[item.kind] ?? ""} FOR UPDATE`,
      item.entityId,
      profile.establishmentId
    );
    if (found.length === 0) return false;

    const { id } = await tx.trashItem.create({
      data: {
        ...item,
        establishmentId: profile.establishmentId,
        deletedById: profile.id,
        deletedByName: by ? userDisplayName(by) : (profile.email ?? ""),
      },
    });
    const model = await readModel(tx);
    const tables = await copyRows(tx, model, id, ROOT_TABLE[item.kind], item.entityId);
    await copyReferences(tx, model, id, tables);
    if (item.kind === "student" && tables.has("Grade")) {
      await tx.trashItem.update({ where: { id }, data: { keep: true } });
    }
    await tx.$executeRawUnsafe(`DELETE FROM ${root} WHERE "id" = $1`, item.entityId);
    await also?.(tx);
    return true;
  }, SLOW);
}

/** Saves the row and every row deleted with it; returns their tables. */
async function copyRows(
  tx: Tx,
  { tables, references }: Model,
  itemId: string,
  rootTable: string,
  rootId: string
) {
  const root = tables.get(rootTable)!;
  await tx.$executeRawUnsafe(
    `INSERT INTO "TrashRow" ("itemId", "table", "key", "data")
     SELECT $1, ${lit(rootTable)}, ${keyOf(root, "t")}, to_jsonb(t)
     FROM ${q(rootTable)} t WHERE t."id" = $2`,
    itemId,
    rootId
  );
  const saved = new Set([rootTable]);
  // Tables that got new rows in the last round: their children come next.
  let fresh = new Set([rootTable]);
  while (fresh.size > 0) {
    const next = new Set<string>();
    for (const ref of references) {
      if (ref.onDelete !== "c" || !fresh.has(ref.parent)) continue;
      if (NOT_SAVED.has(ref.child)) continue;
      const child = tables.get(ref.child)!;
      const type = tables.get(ref.parent)!.columns[ref.parentColumn];
      const count = await tx.$executeRawUnsafe(
        `INSERT INTO "TrashRow" ("itemId", "table", "key", "data")
         SELECT $1, ${lit(ref.child)}, ${keyOf(child, "t")}, to_jsonb(t)
         FROM ${q(ref.child)} t
         WHERE t.${q(ref.column)} IN (
           SELECT (p."data" ->> ${lit(ref.parentColumn)})::${type}
           FROM "TrashRow" p
           WHERE p."itemId" = $1 AND p."table" = ${lit(ref.parent)} AND p."column" = ''
         )
         FOR UPDATE OF t
         ON CONFLICT DO NOTHING`,
        itemId
      );
      if (count > 0) {
        saved.add(ref.child);
        next.add(ref.child);
      }
    }
    fresh = next;
  }
  return saved;
}

/** Notes which rows that stay are about to lose their reference. */
async function copyReferences(
  tx: Tx,
  { tables, references }: Model,
  itemId: string,
  saved: Set<string>
) {
  for (const ref of references) {
    if (ref.onDelete !== "n" || !saved.has(ref.parent)) continue;
    const child = tables.get(ref.child)!;
    const type = tables.get(ref.parent)!.columns[ref.parentColumn];
    await tx.$executeRawUnsafe(
      `INSERT INTO "TrashRow" ("itemId", "table", "key", "column", "data")
       SELECT $1, ${lit(ref.child)}, ${keyOf(child, "t")}, ${lit(ref.column)},
              to_jsonb(t.${q(ref.column)})
       FROM ${q(ref.child)} t
       WHERE t.${q(ref.column)} IN (
         SELECT (p."data" ->> ${lit(ref.parentColumn)})::${type}
         FROM "TrashRow" p
         WHERE p."itemId" = $1 AND p."table" = ${lit(ref.parent)} AND p."column" = ''
       )
       AND NOT EXISTS (
         SELECT 1 FROM "TrashRow" s
         WHERE s."itemId" = $1 AND s."table" = ${lit(ref.child)}
           AND s."key" = ${keyOf(child, "t")} AND s."column" = ''
       )
       FOR UPDATE OF t`,
      itemId
    );
  }
}

// ---------------------------------------------------------------------------
// Restore
// ---------------------------------------------------------------------------

/** Parents before children. */
function inOrder(names: string[], references: Reference[]) {
  const left = new Set(names);
  const order: string[] = [];
  while (left.size > 0) {
    const ready = [...left].filter(
      (name) => !references.some((r) => r.child === name && left.has(r.parent))
    );
    if (ready.length === 0) throw new Error("Tables refer to each other in a circle");
    for (const name of ready) {
      left.delete(name);
      order.push(name);
    }
  }
  return order;
}

async function putBack(tx: Tx, itemId: string) {
  const { tables, references } = await readModel(tx);
  const saved = await tx.$queryRaw<{ table: string }[]>`
    SELECT DISTINCT "table" FROM "TrashRow"
    WHERE "itemId" = ${itemId} AND "column" = ''`;
  const order = inOrder(
    saved.map((row) => row.table).filter((name) => tables.has(name)),
    references
  );

  for (const name of order) {
    for (const ref of references) {
      if (ref.child === name) await settleMissingParent(tx, ref, itemId);
    }
    // Only the columns that were saved: one added since keeps its default.
    const kept = await tx.$queryRaw<{ column: string }[]>`
      SELECT k AS "column"
      FROM "TrashRow" r, jsonb_object_keys(r."data") k
      WHERE r."itemId" = ${itemId} AND r."table" = ${name} AND r."column" = ''
      GROUP BY k`;
    const columns = kept
      .map((row) => row.column)
      .filter((column) => column in tables.get(name)!.columns);
    if (columns.length === 0) continue;
    await tx.$executeRawUnsafe(
      `INSERT INTO ${q(name)} (${columns.map(q).join(", ")})
       SELECT ${columns.map((column) => `t.${q(column)}`).join(", ")}
       FROM "TrashRow" r, jsonb_populate_record(NULL::${q(name)}, r."data") t
       WHERE r."itemId" = $1 AND r."table" = ${lit(name)} AND r."column" = ''`,
      itemId
    );
  }

  const emptied = await tx.$queryRaw<{ table: string; column: string }[]>`
    SELECT DISTINCT "table", "column" FROM "TrashRow"
    WHERE "itemId" = ${itemId} AND "column" <> ''`;
  for (const { table: name, column } of emptied) {
    const ref = references.find((r) => r.child === name && r.column === column);
    if (ref) await refill(tx, tables, ref, itemId);
  }
}

/**
 * A row may refer to something deleted since. If that is in the trash too, the
 * row waits there for it; otherwise it goes the way the database would have
 * sent it: deleted, or its reference emptied.
 */
async function settleMissingParent(tx: Tx, ref: Reference, itemId: string) {
  const orphans = `
    SELECT r."id", r."key", r."data" -> ${lit(ref.column)} AS "value", (
      SELECT o."itemId" FROM "TrashRow" o
      WHERE o."table" = ${lit(ref.parent)} AND o."column" = '' AND o."itemId" <> r."itemId"
        AND o."key" = jsonb_build_object(${lit(ref.parentColumn)}, r."data" -> ${lit(ref.column)})::text
      LIMIT 1
    ) AS "owner"
    FROM "TrashRow" r
    WHERE r."itemId" = $1 AND r."table" = ${lit(ref.child)} AND r."column" = ''
      AND r."data" ->> ${lit(ref.column)} IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM ${q(ref.parent)} p
        WHERE p.${q(ref.parentColumn)}::text = r."data" ->> ${lit(ref.column)}
      )`;
  if (ref.onDelete === "n") {
    await tx.$executeRawUnsafe(
      `WITH orphan AS MATERIALIZED (${orphans}), waiting AS (
         INSERT INTO "TrashRow" ("itemId", "table", "key", "column", "data")
         SELECT "owner", ${lit(ref.child)}, "key", ${lit(ref.column)}, "value"
         FROM orphan WHERE "owner" IS NOT NULL
         ON CONFLICT DO NOTHING
       )
       UPDATE "TrashRow" r
       SET "data" = r."data" || jsonb_build_object(${lit(ref.column)}, NULL)
       FROM orphan WHERE r."id" = orphan."id"`,
      itemId
    );
    return;
  }
  await tx.$executeRawUnsafe(
    `WITH orphan AS MATERIALIZED (${orphans}), waiting AS (
       UPDATE "TrashRow" r SET "itemId" = orphan."owner"
       FROM orphan WHERE r."id" = orphan."id" AND orphan."owner" IS NOT NULL
     )
     DELETE FROM "TrashRow" r USING orphan
     WHERE r."id" = orphan."id" AND orphan."owner" IS NULL`,
    itemId
  );
}

/** Gives back their reference to the rows that lost it, unless they got
 *  another one since. They may be in the trash themselves. */
async function refill(
  tx: Tx,
  tables: Model["tables"],
  ref: Reference,
  itemId: string
) {
  const child = tables.get(ref.child)!;
  const type = tables.get(ref.parent)!.columns[ref.parentColumn];
  const lost = `r."itemId" = $1 AND r."table" = ${lit(ref.child)}
    AND r."column" = ${lit(ref.column)}`;
  await tx.$executeRawUnsafe(
    `UPDATE ${q(ref.child)} t
     SET ${q(ref.column)} = p.${q(ref.parentColumn)}
     FROM "TrashRow" r, ${q(ref.parent)} p
     WHERE ${lost} AND t.${q(ref.column)} IS NULL
       AND ${matchesKey(child, "t", "r")}
       AND p.${q(ref.parentColumn)} = (r."data" #>> '{}')::${type}`,
    itemId
  );
  await tx.$executeRawUnsafe(
    `UPDATE "TrashRow" t
     SET "data" = t."data" || jsonb_build_object(${lit(ref.column)}, r."data")
     FROM "TrashRow" r
     WHERE ${lost} AND t."table" = r."table" AND t."key" = r."key"
       AND t."column" = '' AND t."data" ->> ${lit(ref.column)} IS NULL`,
    itemId
  );
}

/** Which of the school's unique values has been taken since the deletion. */
function takenError(kind: TrashKind, error: unknown) {
  const text = JSON.stringify(error, Object.getOwnPropertyNames(error ?? {}));
  if (!/P2002|23505/.test(text)) return null;
  if (kind === "lesson_note") return "lesson_taken" as const;
  if (text.includes("matricule")) return "matricule_taken" as const;
  if (/email|googleId/.test(text)) return "email_taken" as const;
  return "already_linked" as const;
}

// ---------------------------------------------------------------------------
// Who sees and does what
// ---------------------------------------------------------------------------

/** The direction sees everything but the courses and exams, their teacher's
 *  own. The others see what they may delete, whoever did it, but only their own
 *  announcements, drafts, courses and exams. */
function visibleTo(profile: SessionProfile): Prisma.TrashItemWhereInput {
  const where = { establishmentId: profile.establishmentId };
  if (ADMIN_ROLES.includes(profile.role)) {
    return { ...where, kind: { notIn: ["course", "exam"] } };
  }
  const own: Prisma.TrashItemWhereInput = {
    kind: { in: ["announcement", "lesson_note", "course", "exam"] },
    deletedById: profile.id,
  };
  const shared: TrashKind[] = [];
  if (CALENDAR_ROLES.includes(profile.role)) shared.push("school_event");
  return { ...where, OR: [own, { kind: { in: shared } }] };
}

export async function listTrash(profile: SessionProfile) {
  await eraseExpired(profile.establishmentId);
  const items = await prisma.trashItem.findMany({
    where: visibleTo(profile),
    select: {
      id: true,
      kind: true,
      title: true,
      detail: true,
      role: true,
      keep: true,
      deletedByName: true,
      deletedAt: true,
    },
    orderBy: [{ deletedAt: "desc" }, { id: "desc" }],
  });
  const now = Date.now();
  return items.map(({ keep, role, ...item }) => ({
    ...item,
    role,
    /** null: kept until the direction erases it. */
    daysLeft: keep
      ? null
      : Math.max(
          1,
          Math.ceil((item.deletedAt.getTime() + TRASH_DAYS * DAY - now) / DAY)
        ),
    locked: role !== null && !canManageRole(profile, role),
  }));
}

export async function restoreItem(profile: SessionProfile, id: string) {
  const item = await prisma.trashItem.findFirst({
    where: { AND: [{ id }, visibleTo(profile)] },
  });
  if (!item) return { error: "gone" as const };
  if (item.role && !canManageRole(profile, item.role)) {
    return { error: "forbidden" as const };
  }
  try {
    return await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<unknown[]>`
        SELECT "id" FROM "TrashItem" WHERE "id" = ${id} FOR UPDATE`;
      if (locked.length === 0) return { error: "gone" as const };
      const root = await rootOf(tx, item);
      const missing = await missingParent(tx, item.kind, root);
      if (missing) return { error: missing };
      if (item.kind === "lesson") {
        if (await isSlotTaken(root)) return { error: "slot_taken" as const };
        await startToday(tx, id, root);
      }
      await putBack(tx, id);
      // Never say "restored" about something that did not come back.
      const back = await tx.$queryRawUnsafe<unknown[]>(
        `SELECT 1 FROM ${q(ROOT_TABLE[item.kind])} WHERE "id" = $1`,
        item.entityId
      );
      if (back.length === 0) throw new Error(`Not restored: ${item.kind} ${item.entityId}`);
      await tx.trashItem.delete({ where: { id } });
      return { item };
    }, SLOW);
  } catch (error) {
    const taken = takenError(item.kind, error);
    if (taken) return { error: taken };
    throw error;
  }
}

type Root = Record<string, unknown>;

/** The deleted row itself, as it was. */
async function rootOf(tx: Tx, item: { id: string; kind: TrashKind }) {
  const row = await tx.trashRow.findFirstOrThrow({
    where: { itemId: item.id, table: ROOT_TABLE[item.kind], column: "" },
    select: { data: true },
  });
  return row.data as Root;
}

const text = (value: unknown) => (typeof value === "string" ? value : null);

/** An announcement or a date written for one class must not come back for
 *  everyone; a lesson or an instalment has no place without its class, its
 *  subject or its student. */
async function missingParent(tx: Tx, kind: TrashKind, root: Root) {
  // An account can come back without the record it was linked to.
  if (kind === "user") return null;
  // Nor does a course need its subject.
  if (kind === "course") return null;
  const { classId, sectionId, subjectId, studentId } = root;
  const count = (id: unknown, query: (id: string) => Promise<number>) =>
    typeof id === "string" ? query(id) : 1;
  const [students, ...others] = await Promise.all([
    count(studentId, (id) => tx.student.count({ where: { id } })),
    count(classId, (id) => tx.class.count({ where: { id } })),
    count(sectionId, (id) => tx.section.count({ where: { id } })),
    count(subjectId, (id) => tx.subject.count({ where: { id } })),
  ]);
  if (students === 0) return "student_gone" as const;
  if (others.every((n) => n > 0)) return null;
  return kind === "announcement"
    ? ("audience_gone" as const)
    : ("class_gone" as const);
}

/** The class, the teacher or the room may be busy at that time by now. */
const isSlotTaken = (root: Root) =>
  findLessonConflict({
    classId: String(root.classId),
    staffId: text(root.staffId),
    room: text(root.room),
    dayOfWeek: Number(root.dayOfWeek),
    startTime: String(root.startTime),
    endTime: String(root.endTime),
  });

/**
 * A lesson applies again from today. The weeks before its deletion are already
 * in PastLesson, and nobody was expected in those it spent in the trash.
 */
async function startToday(tx: Tx, itemId: string, root: Root) {
  const today = schoolToday();
  const from = text(root.validFrom);
  if (from && from > today) return;
  await tx.trashRow.updateMany({
    where: { itemId, table: "Lesson", column: "" },
    data: { data: { ...root, validFrom: today } as Prisma.InputJsonObject },
  });
}

/** For good: the direction only. */
export async function eraseItem(profile: SessionProfile, id: string) {
  if (!ADMIN_ROLES.includes(profile.role)) return { error: "forbidden" as const };
  const item = await prisma.trashItem.findFirst({
    where: { AND: [{ id }, visibleTo(profile)] },
  });
  if (!item) return { error: "gone" as const };
  if (item.role && !canManageRole(profile, item.role)) {
    return { error: "forbidden" as const };
  }
  const { count } = await prisma.trashItem.deleteMany({ where: { id } });
  return count === 0 ? { error: "gone" as const } : { item };
}

/** Erases what has been in the trash for too long, in one school or in all. */
export async function eraseExpired(establishmentId?: string) {
  const items = await prisma.trashItem.findMany({
    where: {
      establishmentId,
      keep: false,
      deletedAt: { lt: new Date(Date.now() - TRASH_DAYS * DAY) },
    },
    select: { id: true, establishmentId: true, kind: true, entityId: true, title: true },
  });
  if (items.length === 0) return;
  await prisma.$transaction([
    prisma.trashItem.deleteMany({ where: { id: { in: items.map((i) => i.id) } } }),
    prisma.auditLog.createMany({
      data: items.map((item) => ({
        establishmentId: item.establishmentId,
        action: "purge",
        entityType: auditType(item.kind),
        entityId: item.entityId,
        metadata: { title: item.title, automatic: true },
      })),
    }),
  ]);
}

/** The name the audit log already gives each kind. */
export const auditType = (kind: TrashKind) =>
  kind === "user" ? "user_account" : kind;

// ---------------------------------------------------------------------------
// What can be deleted. The caller has checked the rights.
// ---------------------------------------------------------------------------

/** Financial entries are never deleted, so neither is their student: they are
 *  marked as withdrawn instead. The database holds to it too. */
export async function hasFinancialEntries(studentId: string) {
  const [payments, adjustments] = await Promise.all([
    prisma.payment.count({ where: { studentId } }),
    prisma.feeAdjustment.count({ where: { studentId } }),
  ]);
  return payments + adjustments > 0;
}

export async function trashStudent(profile: SessionProfile, id: string) {
  const student = await prisma.student.findFirst({
    where: { id, establishmentId: profile.establishmentId },
    select: {
      firstName: true,
      lastName: true,
      matricule: true,
      enrollments: {
        select: { class: { select: { name: true } } },
        orderBy: { schoolYear: { startDate: "desc" } },
        take: 1,
      },
    },
  });
  if (!student) return false;
  return moveToTrash(profile, {
    kind: "student",
    entityId: id,
    title: `${student.lastName} ${student.firstName}`,
    detail: [student.matricule, student.enrollments[0]?.class.name]
      .filter(Boolean)
      .join(" · "),
  });
}

export async function trashUser(profile: SessionProfile, id: string) {
  const user = await prisma.user.findFirst({
    where: { id, establishmentId: profile.establishmentId },
    select: { ...nameSelect, role: true },
  });
  if (!user) return false;
  return moveToTrash(profile, {
    kind: "user",
    entityId: id,
    title: userDisplayName(user),
    detail: user.email,
    role: user.role,
  });
}

export async function trashAnnouncement(profile: SessionProfile, id: string) {
  const announcement = await prisma.announcement.findFirst({
    where: { id, establishmentId: profile.establishmentId },
    select: { title: true },
  });
  if (!announcement) return false;
  return moveToTrash(profile, {
    kind: "announcement",
    entityId: id,
    title: announcement.title,
  });
}

/** A draft of the lesson book; false when it has been signed meanwhile. */
export async function trashLessonDraft(profile: SessionProfile, id: string) {
  const note = await prisma.lessonNote.findFirst({
    where: { id, establishmentId: profile.establishmentId },
    select: {
      date: true,
      startTime: true,
      endTime: true,
      class: { select: { name: true } },
      subject: { select: { nameFr: true, nameEn: true } },
    },
  });
  if (!note) return false;
  const day = dayText(note.date);
  return moveToTrash(profile, {
    kind: "lesson_note",
    entityId: id,
    title: `${localName(note.subject, profile.preferredLocale)} · ${note.class.name}`,
    detail: note.startTime ? `${day} · ${note.startTime}–${note.endTime}` : day,
  });
}

const dayText = (date: Date) =>
  date.toISOString().slice(0, 10).split("-").reverse().join("/");

const daysText = (start: Date, end: Date) =>
  start.getTime() === end.getTime()
    ? dayText(start)
    : `${dayText(start)} – ${dayText(end)}`;

/** A lesson of the timetable. */
export async function trashLesson(profile: SessionProfile, id: string) {
  const lesson = await prisma.lesson.findFirst({
    where: { id, establishmentId: profile.establishmentId },
    select: {
      establishmentId: true,
      classId: true,
      subjectId: true,
      staffId: true,
      dayOfWeek: true,
      startTime: true,
      endTime: true,
      validFrom: true,
      class: { select: { name: true } },
      subject: { select: { nameFr: true, nameEn: true } },
    },
  });
  if (!lesson) return false;
  const { class: klass, subject, ...past } = lesson;
  // 1 = Monday; so was 1 January 2024.
  const weekday = new Intl.DateTimeFormat(profile.preferredLocale, {
    weekday: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(2024, 0, lesson.dayOfWeek)));
  // The lesson book still counts the hours of the weeks it was given in.
  const yesterday = new Date(Date.parse(schoolToday()) - DAY);
  const wasGiven = !lesson.validFrom || lesson.validFrom <= yesterday;
  return moveToTrash(
    profile,
    {
      kind: "lesson",
      entityId: id,
      title: `${localName(subject, profile.preferredLocale)} · ${klass.name}`,
      detail: `${weekday} · ${lesson.startTime}–${lesson.endTime}`,
    },
    async (tx) => {
      if (wasGiven) {
        await tx.pastLesson.create({ data: { ...past, validTo: yesterday } });
      }
    }
  );
}

/** An exam or a class council. */
export async function trashEvent(profile: SessionProfile, id: string) {
  const event = await prisma.schoolEvent.findFirst({
    where: { id, establishmentId: profile.establishmentId },
    select: {
      title: true,
      startDate: true,
      endDate: true,
      class: { select: { name: true } },
    },
  });
  if (!event) return false;
  return moveToTrash(profile, {
    kind: "school_event",
    entityId: id,
    title: event.title,
    detail: [daysText(event.startDate, event.endDate), event.class?.name]
      .filter(Boolean)
      .join(" · "),
  });
}

export async function trashHoliday(profile: SessionProfile, id: string) {
  const holiday = await prisma.holiday.findFirst({
    where: { id, establishmentId: profile.establishmentId },
    select: { name: true, startDate: true, endDate: true },
  });
  if (!holiday) return false;
  return moveToTrash(profile, {
    kind: "holiday",
    entityId: id,
    title: holiday.name,
    detail: daysText(holiday.startDate, holiday.endDate),
  });
}

/** A course of the briefcase. Its files stay where they are until it is erased
 *  from the trash (lib/briefcase/storage.ts). */
export async function trashCourse(profile: SessionProfile, id: string) {
  const course = await prisma.course.findFirst({
    where: {
      id,
      establishmentId: profile.establishmentId,
      staffId: profile.staffId ?? "",
    },
    select: {
      title: true,
      subject: { select: { nameFr: true, nameEn: true } },
      classes: { select: { class: { select: { name: true } } } },
    },
  });
  if (!course) return false;
  return moveToTrash(profile, {
    kind: "course",
    entityId: id,
    title: course.title,
    detail: [
      course.subject && localName(course.subject, profile.preferredLocale),
      course.classes.map((c) => c.class.name).join(", "),
    ]
      .filter(Boolean)
      .join(" · "),
  });
}

/** An exam of the briefcase: the parents it was sent to no longer see it. */
export async function trashExam(profile: SessionProfile, id: string) {
  const exam = await prisma.exam.findFirst({
    where: {
      id,
      establishmentId: profile.establishmentId,
      staffId: profile.staffId ?? "",
    },
    select: {
      title: true,
      subject: { select: { nameFr: true, nameEn: true } },
      class: { select: { name: true } },
    },
  });
  if (!exam) return false;
  return moveToTrash(profile, {
    kind: "exam",
    entityId: id,
    title: exam.title,
    detail: `${localName(exam.subject, profile.preferredLocale)} · ${exam.class.name}`,
  });
}

export async function trashInstallment(profile: SessionProfile, id: string) {
  const installment = await prisma.feeInstallment.findFirst({
    where: { id, establishmentId: profile.establishmentId },
    select: {
      label: true,
      amount: true,
      dueDate: true,
      student: { select: { firstName: true, lastName: true } },
    },
  });
  if (!installment) return false;
  const { label, amount, dueDate, student } = installment;
  return moveToTrash(profile, {
    kind: "fee_installment",
    entityId: id,
    title: `${label} · ${student.lastName} ${student.firstName}`,
    detail: `${amount.toLocaleString("fr-FR")} FCFA · ${dayText(dueDate)}`,
  });
}
