/*
 * Three teachers to try the attendance module with, and nobody else followed.
 *
 *   npx tsx --env-file=<file> scripts/test-teachers.ts create
 *   npx tsx --env-file=<file> scripts/test-teachers.ts lesson 14:30   (today, 1 h)
 *   npx tsx --env-file=<file> scripts/test-teachers.ts remove
 *
 * "create" prints the passwords once: they are kept nowhere. "remove" turns
 * the module off, then deletes what "create" made and nothing else.
 */
import { randomInt } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../lib/generated/prisma/client";

const DOMAIN = "@essai-presence.test";
const CLASS = "TEST Présence";
const ROOM = "Salle TEST";
const NAMES = ["Un", "Deux", "Trois"];
const START = ["08:00", "09:00", "10:00"];
const END = ["09:00", "10:00", "11:00"];

const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: process.env.DIRECT_URL || process.env.DATABASE_URL,
  }),
});

const LETTERS = "abcdefghjkmnpqrstuvwxyz";
const letters = (n: number) =>
  Array.from({ length: n }, () => LETTERS[randomInt(LETTERS.length)]).join("");
const newPassword = () =>
  `${letters(4).replace(/^./, (c) => c.toUpperCase())}-${letters(4)}-${randomInt(1000, 10000)}`;

const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Douala" }).format(new Date());

async function theSchool() {
  const schools = await prisma.establishment.findMany({
    where: { schoolYears: { some: { isCurrent: true } } },
    select: { id: true, name: true },
  });
  if (schools.length !== 1) throw new Error(`${schools.length} schools, expected 1`);
  return schools[0];
}

const testers = (establishmentId: string) =>
  prisma.user.findMany({
    where: { establishmentId, role: "enseignant", email: { endsWith: DOMAIN } },
    select: { id: true, email: true, staffId: true },
    orderBy: { email: "asc" },
  });

async function create() {
  const { id: establishmentId, name } = await theSchool();
  if ((await testers(establishmentId)).length > 0) throw new Error("Already created");
  const year = await prisma.schoolYear.findFirstOrThrow({
    where: { establishmentId, isCurrent: true },
  });
  const subject = await prisma.subject.findFirstOrThrow({
    where: { establishmentId },
    orderBy: { createdAt: "asc" },
  });
  const people = await Promise.all(
    NAMES.map(async (firstName, i) => {
      const password = newPassword();
      return {
        firstName,
        email: `prof${i + 1}${DOMAIN}`,
        password,
        passwordHash: await bcrypt.hash(password, 12),
      };
    })
  );
  await prisma.$transaction(async (tx) => {
    const klass = await tx.class.create({
      data: {
        establishmentId,
        schoolYearId: year.id,
        sectionId: subject.sectionId,
        name: CLASS,
        level: "TEST",
      },
    });
    await tx.room.create({ data: { establishmentId, name: ROOM } });
    const ids: string[] = [];
    for (const [i, p] of people.entries()) {
      const staff = await tx.staff.create({
        data: {
          establishmentId,
          lastName: "TEST",
          firstName: p.firstName,
          civility: "M.",
          email: p.email,
          position: "Enseignant",
        },
      });
      ids.push(staff.id);
      await tx.user.create({
        data: {
          establishmentId,
          email: p.email,
          passwordHash: p.passwordHash,
          role: "enseignant",
          staffId: staff.id,
        },
      });
      await tx.lesson.createMany({
        data: [1, 2, 3, 4, 5].map((dayOfWeek) => ({
          establishmentId,
          classId: klass.id,
          subjectId: subject.id,
          staffId: staff.id,
          dayOfWeek,
          startTime: START[i],
          endTime: END[i],
          room: ROOM,
          validFrom: new Date(today()),
        })),
      });
    }
    const on = { mode: "live" as const, followedIds: ids, since: new Date() };
    await tx.teacherAttendanceSettings.upsert({
      where: { establishmentId },
      create: { establishmentId, ...on },
      update: on,
    });
  });
  console.log(`${name}: module on, for these teachers only`);
  for (const p of people) console.log(`${p.email}  ${p.password}`);
}

/** A lesson of today for each of them, even on a holiday. */
async function lesson(start = "") {
  if (!/^([01]\d|2[0-2]):[0-5]\d$/.test(start)) throw new Error("Time as HH:MM");
  const { id: establishmentId } = await theSchool();
  const klass = await prisma.class.findFirstOrThrow({
    where: { establishmentId, name: CLASS },
    include: { lessons: { take: 1 } },
  });
  const end = `${String(Number(start.slice(0, 2)) + 1).padStart(2, "0")}${start.slice(2)}`;
  const date = new Date(today());
  for (const [i, t] of (await testers(establishmentId)).entries()) {
    const change = {
      newDate: date,
      newStartTime: start,
      newEndTime: end,
      newRoom: ROOM,
      reason: "Essai",
    };
    await prisma.lessonChange.upsert({
      where: {
        classId_date_startTime: { classId: klass.id, date, startTime: START[i] },
      },
      create: {
        establishmentId,
        classId: klass.id,
        subjectId: klass.lessons[0].subjectId,
        staffId: t.staffId!,
        date,
        startTime: START[i],
        endTime: END[i],
        ...change,
      },
      update: change,
    });
  }
  console.log(`Lessons today ${start} - ${end}`);
}

async function remove() {
  const { id: establishmentId } = await theSchool();
  const users = await testers(establishmentId);
  const staffIds = users.flatMap((u) => u.staffId ?? []);
  await prisma.$transaction([
    prisma.teacherAttendanceSettings.updateMany({
      where: { establishmentId },
      data: { mode: "off", followedIds: [] },
    }),
    prisma.user.deleteMany({ where: { id: { in: users.map((u) => u.id) } } }),
    prisma.class.deleteMany({ where: { establishmentId, name: CLASS } }),
    prisma.staff.deleteMany({ where: { id: { in: staffIds } } }),
    prisma.room.deleteMany({ where: { establishmentId, name: ROOM } }),
  ]);
  console.log(`Module off, ${users.length} test teachers removed`);
}

const [command, argument] = process.argv.slice(2);
const run = { create, lesson: () => lesson(argument), remove }[command];
if (!run) throw new Error("create, lesson HH:MM or remove");
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
