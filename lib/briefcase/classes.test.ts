/*
 * What the class mode is given, and the roll calls it sends late, on a real
 * database: npm run test:db
 * Refuses to run anywhere but on a database whose name ends in "_test".
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import type { SessionProfile } from "@/lib/auth/session";
import { schoolToday } from "@/lib/attendance";
import { addDays } from "@/lib/lesson-book/rules";
import { saveSession } from "@/lib/lesson-book/service";
import { prisma } from "@/lib/prisma";
import type { Teacher } from "./service";

if (!/_test(\?|$)/.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("DATABASE_URL must name a database ending in _test");
}
// These only work inside a request.
const load = createRequire(__filename);
load("next/cache").revalidatePath = () => {};
load("next/server").after = () => {};
const instead = (path: string, exports: object) => {
  const id = load.resolve(path);
  load.cache[id] = { id, loaded: true, exports } as unknown as NodeModule;
};
instead("../student-alerts", { refreshAbsenceAlerts: () => {} });
instead("../holidays", { getUpcomingHolidays: async () => [] });
const { getClassLesson, getClassPlan } = load("./classes") as typeof import("./classes");
const { pickCourse, saveProgress } = load("./service") as typeof import("./service");
const { saveRollCall } = load("../roll-call") as typeof import("@/lib/roll-call");

const today = schoolToday();
let school: string;
let year: string;
let maths: string;
let mine: string;
let other: string;
let courseId: string;
let teacher: Teacher;
let guardianId: string;
const pupils: string[] = [];

async function person(
  role: SessionProfile["role"],
  links: Partial<Pick<SessionProfile, "staffId" | "guardianId">>
): Promise<SessionProfile> {
  const user = await prisma.user.create({
    data: {
      establishmentId: school,
      email: `${randomUUID()}@example.test`,
      passwordHash: "x",
      role,
      ...links,
    },
  });
  return {
    id: user.id,
    email: user.email,
    establishmentId: school,
    role,
    sectionScope: null,
    staffId: null,
    studentId: null,
    guardianId: null,
    preferredLocale: "fr",
    ...links,
  };
}
async function pupil(lastName: string, classId: string) {
  const { id } = await prisma.student.create({
    data: {
      establishmentId: school,
      firstName: "Élève",
      lastName,
      matricule: randomUUID(),
      enrollments: { create: { classId, schoolYearId: year } },
    },
  });
  return id;
}

before(async () => {
  school = (await prisma.establishment.create({ data: { name: `Classe ${randomUUID()}` } })).id;
  year = (
    await prisma.schoolYear.create({
      data: {
        establishmentId: school,
        label: "Essai",
        startDate: new Date(addDays(today, -60)),
        endDate: new Date(addDays(today, 60)),
        isCurrent: true,
      },
    })
  ).id;
  const section = await prisma.section.create({
    data: { establishmentId: school, code: "FR", nameFr: "F", nameEn: "F" },
  });
  const base = { establishmentId: school, sectionId: section.id };
  maths = (await prisma.subject.create({ data: { ...base, nameFr: "Maths", nameEn: "Maths" } })).id;
  const staff = await prisma.staff.create({
    data: { establishmentId: school, firstName: "Claire", lastName: "TEST", position: "Enseignante" },
  });
  teacher = (await person("enseignant", { staffId: staff.id })) as Teacher;
  const klass = (name: string) =>
    prisma.class.create({ data: { ...base, schoolYearId: year, name, level: "3e" } });
  mine = (await klass("3e")).id;
  other = (await klass("4e")).id;
  await prisma.staffAssignment.create({
    data: { staffId: staff.id, classId: mine, subjectId: maths },
  });
  await prisma.lessonBookSettings
    .create({ data: { establishmentId: school, trackedFrom: new Date(addDays(today, -60)) } })
    .catch(() => {});
  for (let dayOfWeek = 0; dayOfWeek <= 6; dayOfWeek++) {
    // A double lesson with the class, then one with a class not assigned.
    for (const [classId, startTime, endTime] of [
      [mine, "08:00", "08:55"],
      [mine, "08:55", "09:50"],
      [other, "10:00", "10:55"],
    ]) {
      await prisma.lesson.create({
        data: { establishmentId: school, classId, subjectId: maths, staffId: staff.id, dayOfWeek, startTime, endTime, room: "B2" },
      });
    }
  }
  for (const name of ["ABENA", "BELLO", "DJOMO"]) pupils.push(await pupil(name, mine));
  await pupil("AILLEURS", other);
  const guardian = await prisma.guardian.create({
    data: {
      establishmentId: school,
      firstName: "Rose",
      lastName: "BELLO",
      phone: "600000000",
      students: { create: { studentId: pupils[1], relationship: "mère" } },
    },
  });
  guardianId = guardian.id;
  await person("parent", { guardianId });
  courseId = (
    await prisma.course.create({
      data: {
        establishmentId: school,
        staffId: staff.id,
        subjectId: maths,
        title: "Équations",
        kind: "pdf",
        ready: true,
        classes: { create: { classId: mine } },
      },
    })
  ).id;
  for (let position = 1; position <= 3; position++) {
    const file = await prisma.storedFile.create({
      data: { establishmentId: school, mime: "image/jpeg", size: 3, data: new Uint8Array([1, 2, 3]) },
    });
    await prisma.coursePage.create({
      data: { courseId, position, width: 10, height: 14, size: 3, fileId: file.id },
    });
  }
});
after(async () => {
  await prisma.establishment.delete({ where: { id: school } }).catch(() => {});
  await prisma.$disconnect();
});

const yesterday = addDays(today, -1);
const open = (date = yesterday, start = "08:00", classId = mine) =>
  getClassLesson(teacher, "fr", { classId, date, start });
const call = (absent: string[], takenAt: Date, ids = pupils) =>
  saveRollCall(
    teacher,
    {
      class_id: mine,
      subject_id: maths,
      date: yesterday,
      at: "08:00",
      entries: ids.map((id) => ({
        student_id: id,
        absent: absent.includes(id),
        late: false,
        justified: false,
      })),
    },
    { takenAt }
  );
const messages = () => prisma.notification.count({ where: { guardianId } });

test("a lesson comes with its course, its pupils and its lesson book", async () => {
  assert.deepEqual(
    await pickCourse(teacher, { courseId, classId: mine, subjectId: maths, date: yesterday, startTime: "08:55" }),
    { ok: true }
  );
  // Asked for by its second period: the double lesson is one.
  const lesson = await open(yesterday, "08:55");
  assert.equal(lesson?.startTime, "08:00");
  assert.equal(lesson?.endTime, "09:50");
  assert.equal(lesson?.course?.id, courseId);
  assert.equal(lesson?.course?.page, 1);
  assert.equal(lesson?.roll?.called, false);
  assert.deepEqual(lesson?.roll?.pupils.map((p) => p.name), ["ABENA Élève", "BELLO Élève", "DJOMO Élève"]);
  assert.equal(lesson?.form?.values.enrolledCount, 3);
  assert.equal(lesson?.form?.values.startTime, "08:00");
  assert.equal(await open(yesterday, "12:00"), null);
});

test("the names of a class that is not theirs never leave", async () => {
  const lesson = await open(yesterday, "10:00", other);
  assert.equal(lesson?.roll, null);
  assert.equal(lesson?.form, null);
  const colleague = await prisma.staff.create({
    data: { establishmentId: school, firstName: "Paul", lastName: "AUTRE", position: "Enseignant" },
  });
  const profile = (await person("enseignant", { staffId: colleague.id })) as Teacher;
  assert.equal(await getClassLesson(profile, "fr", { classId: mine, date: yesterday, start: "08:00" }), null);
  assert.deepEqual((await getClassPlan(profile, "fr")).lessons, []);
});

test("the device gets today and the next school day", async () => {
  const plan = await getClassPlan(teacher, "fr");
  assert.equal(plan.userId, teacher.id);
  assert.deepEqual([...new Set(plan.lessons.map((l) => l.date))], [today, addDays(today, 1)]);
  assert.equal(plan.lessons.length, 4);
  // The course goes on from yesterday.
  assert.deepEqual(plan.wanted, [courseId]);
});

test("a roll call sent late is saved once, and never over a newer one", async () => {
  const taken = new Date(Date.now() - 3_600_000);
  const before = await messages();
  // Someone has left the class since the device was made ready.
  const gone = await pupil("PARTI", other);
  assert.ok("success" in (await call([pupils[1]], taken, [...pupils, gone])));
  assert.equal(await messages(), before + 1);
  assert.equal((await open())?.roll?.called, true);
  assert.equal((await open())?.form?.values.absentCount, 1);

  // The answer was lost: the same one again tells nobody.
  assert.ok("success" in (await call([pupils[1]], new Date(taken.getTime() + 500))));
  assert.equal(await messages(), before + 1);

  // Corrected at the discipline office meanwhile.
  assert.ok("success" in (await call([], new Date())));
  assert.deepEqual(await call([pupils[1]], taken), { error: "newer" });
  assert.equal((await open())?.roll?.pupils.some((p) => p.absent), false);
  assert.equal(await prisma.absence.count({ where: { classId: mine } }), 0);
});

test("a class called for the whole day stays so", async () => {
  const date = new Date(addDays(today, -2));
  await prisma.attendanceRecord.createMany({
    data: pupils.map((studentId) => ({
      studentId,
      classId: mine,
      date,
      present: true,
      recordedByRole: "censeur" as const,
      recordedAt: new Date(Date.now() - 7_200_000),
    })),
  });
  const result = await saveRollCall(
    teacher,
    {
      class_id: mine,
      subject_id: maths,
      date: addDays(today, -2),
      at: "08:00",
      entries: pupils.map((id) => ({ student_id: id, absent: id === pupils[0], late: false, justified: false })),
    },
    { takenAt: new Date(Date.now() - 3_600_000) }
  );
  assert.ok("success" in result);
  assert.equal(await prisma.lessonRollCall.count({ where: { classId: mine, date } }), 0);
  assert.equal(await prisma.absence.count({ where: { classId: mine, date } }), 1);
  assert.equal((await open(addDays(today, -2)))?.roll?.called, true);
});

test("the end of the lesson says where to start next time", async () => {
  const progress = (page: number, finished?: boolean) =>
    saveProgress(teacher, { courseId, classId: mine, page, finished });
  const next = async () => (await open(today))?.course ?? null;
  // The last page is next, but not read yet.
  await progress(3, false);
  assert.equal((await next())?.page, 3);
  await progress(3, true);
  assert.equal(await next(), null);
  // Read again: the page tells, as before.
  await progress(2);
  assert.equal((await next())?.page, 2);
});

test("a signed session is found again by its lesson", async () => {
  const form = (await open())!.form!;
  const saved = await saveSession(teacher, {
    id: null,
    clientId: randomUUID(),
    mutationId: randomUUID(),
    baseVersion: 0,
    action: "sign",
    deviceAt: null,
    values: { ...form.values, lesson: "Équations. Pages 1 à 2 du cours." },
  });
  assert.ok("ok" in saved);
  const after = (await open())!.form!;
  assert.equal(after.noteId, saved.id);
  assert.equal(after.status, "signed");
});
