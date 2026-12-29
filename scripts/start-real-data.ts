/*
 * Fills a new, empty database with what the school keeps when it leaves the
 * sample data: its settings, sections, year, terms, classes, subjects, fees and
 * holidays, and the accounts of real people. Students, parents, staff, marks,
 * lessons and money of the samples stay behind.
 *
 *   SOURCE_URL=<current> TARGET_URL=<new, migrated> npx tsx scripts/start-real-data.ts
 *   … npx tsx scripts/start-real-data.ts copy
 *
 * Without "copy" it only says what it would do. The current database is opened
 * read-only; the new one must hold no school yet.
 */
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client";

/**
 * The sample accounts all have an address in a reserved domain. Families who
 * opened their account with a code have no address: they stay behind too, with
 * the students they belong to.
 */
const REAL = `"email" NOT LIKE '%.test'`;
const REAL_USERS = `(SELECT "id" FROM "User" WHERE ${REAL})`;
const ofRealUser = `"userId" IN ${REAL_USERS}`;

type Row = Record<string, unknown>;
/** In an order that respects the links between tables. */
const TABLES: { name: string; where?: string; change?: Row }[] = [
  { name: "Establishment", change: { feeReminderRunOn: null, feeReminderCount: 0 } },
  { name: "Section" },
  { name: "SchoolYear", where: `"isCurrent"` },
  { name: "Term" },
  { name: "Sequence" },
  { name: "Holiday" },
  { name: "Class", change: { mainTeacherId: null } },
  { name: "Subject" },
  { name: "ClassSubject" },
  { name: "FeeSchedule" },
  { name: "LessonBookSettings" },
  { name: "TeacherAttendanceSettings", change: { mode: "off", followedIds: [] } },
  { name: "SchoolStamp" },
  { name: "PrincipalStamp" },
  { name: "Staff", where: `"id" IN (SELECT "staffId" FROM "User" WHERE ${REAL})` },
  { name: "Guardian", where: `"id" IN (SELECT "guardianId" FROM "User" WHERE ${REAL})` },
  { name: "User", where: REAL, change: { studentId: null } },
  // Readable only if the site keeps the same AUTH_SECRET.
  { name: "SecondFactor", where: ofRealUser },
  { name: "RecoveryCode", where: ofRealUser },
  { name: "UserPhoto", where: ofRealUser },
  { name: "UserSignature", where: ofRealUser },
  { name: "SealGrant", where: ofRealUser },
  { name: "PushSubscription", where: ofRealUser },
];

const open = (name: "SOURCE_URL" | "TARGET_URL") => {
  const connectionString = process.env[name];
  if (!connectionString) throw new Error(`${name} missing`);
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
};
type Db = Pick<PrismaClient, "$queryRawUnsafe">;
const count = async (db: Db, table: string) =>
  (await db.$queryRawUnsafe<{ n: number }[]>(`SELECT count(*)::int n FROM "${table}"`))[0].n;
const migrations = async (db: Db) =>
  (
    await db.$queryRawUnsafe<{ name: string }[]>(
      `SELECT migration_name name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL ORDER BY 1`
    )
  )
    .map((m) => m.name)
    .join();

async function main() {
  const command = process.argv[2] ?? "check";
  if (!["check", "copy"].includes(command)) throw new Error(`Unknown command: ${command}`);
  const [source, target] = [open("SOURCE_URL"), open("TARGET_URL")];
  try {
    if ((await count(target, "Establishment")) > 0) {
      throw new Error("The new database already holds a school: nothing done");
    }
    const { kept, left } = await source.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
        if ((await migrations(tx)) !== (await migrations(target))) {
          throw new Error("The two databases do not have the same migrations");
        }
        const kept = new Map<string, Row[]>();
        for (const { name, where, change } of TABLES) {
          const rows = await tx.$queryRawUnsafe<{ row: Row }[]>(
            `SELECT row_to_json(t) "row" FROM "${name}" t ${where ? `WHERE ${where}` : ""}`
          );
          kept.set(name, rows.map(({ row }) => ({ ...row, ...change })));
        }
        const all = await tx.$queryRawUnsafe<{ name: string }[]>(
          `SELECT tablename "name" FROM pg_tables WHERE schemaname = 'public' AND tablename NOT LIKE '\\_%' ORDER BY 1`
        );
        const left: string[] = [];
        for (const { name } of all) {
          const n = (await count(tx, name)) - (kept.get(name)?.length ?? 0);
          if (n > 0) left.push(`${name} ${n}`);
        }
        return { kept, left };
      },
      { isolationLevel: "RepeatableRead", timeout: 120_000, maxWait: 20_000 }
    );
    for (const [name, rows] of kept) if (rows.length) console.log(`${name}: ${rows.length}`);
    console.log(`Real people: ${kept.get("User")!.map((u) => u.role).sort().join(", ")}`);
    console.log(`Left behind: ${left.join(", ")}`);
    if (command === "check") return;

    await target.$transaction(
      async (tx) => {
        for (const [name, rows] of kept) {
          await tx.$executeRawUnsafe(
            `INSERT INTO "${name}" SELECT * FROM json_populate_recordset(NULL::"${name}", $1::json)`,
            JSON.stringify(rows)
          );
          const n = await count(tx, name);
          if (n !== rows.length) throw new Error(`${name}: ${n} instead of ${rows.length}`);
        }
      },
      { timeout: 120_000, maxWait: 20_000 }
    );
    console.log("Copied.");
  } finally {
    await Promise.all([source.$disconnect(), target.$disconnect()]);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
