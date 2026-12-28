/*
 * Who may do what with a course, on a real database: npm run test:db
 * Refuses to run anywhere but on a database whose name ends in "_test".
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import type { SessionProfile } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { listTrash, restoreItem, trashCourse } from "@/lib/trash";
import type { CourseValues } from "@/lib/validation/briefcase";
import { getCourses, getReadingCourse, getSharedCourses, readerScope } from "./queries";
import {
  addFile,
  addPage,
  createCourse,
  finishCourse,
  pickCourse,
  saveProgress,
  updateCourse,
  usedBytes,
} from "./service";
import { MAX_TEACHER_BYTES, MAX_TOTAL_BYTES } from "./rules";
import { sweepFiles } from "./storage";

if (!/_test(\?|$)/.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("DATABASE_URL must name a database ending in _test");
}

type Teacher = SessionProfile & { staffId: string };
let school: string;
let year: string;
let maths: string;
const classes: Record<string, string> = {};
const people: Record<string, SessionProfile> = {};
const teacher = () => people.teacher as Teacher;
const colleague = () => people.colleague as Teacher;

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(100).fill(7)]);
const DOCX = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]);
const A4 = { width: 1272, height: 1800 };

async function person(
  role: SessionProfile["role"],
  key: string,
  links: Partial<Pick<SessionProfile, "staffId" | "studentId" | "guardianId">> = {}
) {
  const user = await prisma.user.create({
    data: {
      establishmentId: school,
      email: `${key}-${randomUUID()}@example.test`,
      passwordHash: "x",
      role,
      ...links,
    },
  });
  people[key] = {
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
async function staff(key: string) {
  const { id } = await prisma.staff.create({
    data: { establishmentId: school, firstName: key, lastName: "TEST", position: "Enseignant" },
  });
  await person("enseignant", key, { staffId: id });
  return id;
}
async function pupil(key: string, classId: string) {
  const student = await prisma.student.create({
    data: {
      establishmentId: school,
      firstName: key,
      lastName: "TEST",
      matricule: randomUUID(),
      enrollments: { create: { classId, schoolYearId: year } },
    },
  });
  await person("eleve", key, { studentId: student.id });
  return student.id;
}

const filing = (change: Partial<CourseValues> = {}): CourseValues => ({
  title: "Équations",
  subjectId: maths,
  classIds: [classes["3e"]],
  syllabusLessonId: null,
  shared: false,
  reuse: true,
  note: "Deux élèves au tableau",
  ...change,
});
/** A course with its pages, in the briefcase. */
async function course(change: Partial<CourseValues> = {}, pages = 2) {
  const made = await createCourse(teacher(), "pdf", filing(change));
  assert.ok("id" in made);
  for (let position = 1; position <= pages; position++) {
    assert.deepEqual(await addPage(teacher(), made.id, { position, ...A4 }, JPEG), { ok: true });
  }
  assert.deepEqual(await finishCourse(teacher(), made.id, pages), { ok: true });
  return made.id;
}

before(async () => {
  school = (await prisma.establishment.create({ data: { name: "Lycée test" } })).id;
  year = (
    await prisma.schoolYear.create({
      data: {
        establishmentId: school,
        label: "2026-2027",
        startDate: new Date("2026-09-01"),
        endDate: new Date("2027-07-15"),
        isCurrent: true,
      },
    })
  ).id;
  const section = await prisma.section.create({
    data: { establishmentId: school, code: "FR", nameFr: "F", nameEn: "F" },
  });
  const base = { establishmentId: school, sectionId: section.id };
  for (const name of ["3e", "1A", "2C"]) {
    classes[name] = (
      await prisma.class.create({ data: { ...base, schoolYearId: year, name, level: name } })
    ).id;
  }
  maths = (await prisma.subject.create({ data: { ...base, nameFr: "Maths", nameEn: "Maths" } })).id;
  const staffId = await staff("teacher");
  await staff("colleague");
  for (const name of ["3e", "1A"]) {
    await prisma.staffAssignment.create({
      data: { staffId, classId: classes[name], subjectId: maths },
    });
    await prisma.lesson.create({
      data: {
        establishmentId: school,
        classId: classes[name],
        subjectId: maths,
        staffId,
        dayOfWeek: 1,
        startTime: name === "3e" ? "08:00" : "10:00",
        endTime: name === "3e" ? "09:00" : "11:00",
      },
    });
  }
  const child = await pupil("pupil", classes["3e"]);
  await pupil("other", classes["1A"]);
  const guardian = await prisma.guardian.create({
    data: {
      establishmentId: school,
      firstName: "Parent",
      lastName: "TEST",
      phone: "600000000",
      students: { create: { studentId: child, relationship: "mother" } },
    },
  });
  await person("parent", "parent", { guardianId: guardian.id });
  await person("direction", "principal");
});

after(async () => {
  await prisma.trashItem.deleteMany({ where: { establishmentId: school } });
  await prisma.course.deleteMany({ where: { establishmentId: school } });
  await prisma.student.deleteMany({ where: { establishmentId: school } });
  await prisma.establishment.delete({ where: { id: school } });
  await prisma.$disconnect();
});

test("a course only enters the briefcase once all its pages are there", async () => {
  const made = await createCourse(teacher(), "pdf", filing());
  assert.ok("id" in made);
  await addPage(teacher(), made.id, { position: 1, ...A4 }, JPEG);
  await addPage(teacher(), made.id, { position: 3, ...A4 }, JPEG);
  assert.deepEqual(await finishCourse(teacher(), made.id, 3), { error: "failed" });
  // Page 2 is still missing even when the count is right.
  assert.deepEqual(await finishCourse(teacher(), made.id, 2), { error: "failed" });
  const list = () => getCourses(teacher().staffId, "fr");
  assert.equal((await list()).some((c) => c.id === made.id), false);

  await addPage(teacher(), made.id, { position: 2, ...A4 }, JPEG);
  // Sent twice by a phone that lost the network: it replaces itself.
  const before = await prisma.storedFile.count();
  assert.deepEqual(await addPage(teacher(), made.id, { position: 2, ...A4 }, JPEG), { ok: true });
  assert.equal(await prisma.storedFile.count(), before);
  assert.deepEqual(await finishCourse(teacher(), made.id, 3), { ok: true });
  const [found] = (await list()).filter((c) => c.id === made.id);
  assert.equal(found.pages, 3);
  assert.equal(found.size, JPEG.length * 3);
  // Closed: nothing can be slipped in afterwards.
  assert.deepEqual(await addPage(teacher(), made.id, { position: 4, ...A4 }, JPEG), { error: "gone" });
});

test("only pictures are pages, only Word and PowerPoint are files", async () => {
  const pdf = await createCourse(teacher(), "pdf", filing());
  const office = await createCourse(teacher(), "office", filing());
  assert.ok("id" in pdf && "id" in office);
  assert.deepEqual(await addPage(teacher(), pdf.id, { position: 1, ...A4 }, DOCX), { error: "file_type" });
  assert.deepEqual(await addFile(teacher(), office.id, "a.html", DOCX), { error: "file_type" });
  assert.deepEqual(await addFile(teacher(), office.id, "a.docx", JPEG), { error: "file_type" });
  assert.deepEqual(await addFile(teacher(), pdf.id, "a.docx", DOCX), { error: "gone" });
  assert.deepEqual(await addFile(teacher(), office.id, "../cours.docx", DOCX), { ok: true });
  assert.deepEqual(await finishCourse(teacher(), office.id, 0), { ok: true });
  const read = await getReadingCourse(teacher(), office.id, "fr");
  assert.equal(read?.fileName, "..cours.docx");
});

test("nobody touches the course of someone else", async () => {
  const id = await course();
  assert.equal(await getReadingCourse(colleague(), id, "fr"), null);
  assert.equal(await getReadingCourse(people.principal, id, "fr"), null);
  assert.equal(await readerScope(people.principal), null);
  assert.deepEqual(await updateCourse(colleague(), id, filing()), { error: "gone" });
  assert.deepEqual(await addPage(colleague(), id, { position: 1, ...A4 }, JPEG), { error: "gone" });
  assert.deepEqual(await finishCourse(colleague(), id, 2), { error: "gone" });
  assert.equal(await trashCourse(colleague(), id), false);
  assert.equal(await saveProgress(colleague(), { courseId: id, classId: null, page: 2 }), false);
});

test("a class or a subject that is not theirs is refused", async () => {
  assert.deepEqual(await createCourse(teacher(), "pdf", filing({ classIds: [classes["2C"]] })), { error: "invalid" });
  assert.deepEqual(await createCourse(colleague(), "pdf", filing()), { error: "invalid" });
  assert.deepEqual(await createCourse(teacher(), "pdf", filing({ syllabusLessonId: "nothing" })), { error: "invalid" });
});

test("pupils and parents read a course once it is shared with their class", async () => {
  const id = await course();
  for (const who of ["pupil", "parent", "other"]) {
    assert.equal(await getReadingCourse(people[who], id, "fr"), null, who);
  }
  await updateCourse(teacher(), id, filing({ shared: true }));
  for (const who of ["pupil", "parent"]) {
    const read = await getReadingCourse(people[who], id, "fr");
    assert.equal(read?.pages.length, 2, who);
    // The teacher's own words and progress stay theirs.
    assert.equal(read?.note, null, who);
    assert.deepEqual(read?.classes, [], who);
  }
  assert.equal(await getReadingCourse(people.other, id, "fr"), null);
  assert.ok((await getSharedCourses(classes["3e"], "fr")).some((c) => c.id === id));
  assert.equal((await getSharedCourses(classes["1A"], "fr")).length, 0);

  await updateCourse(teacher(), id, filing({ shared: false }));
  assert.equal(await getReadingCourse(people.pupil, id, "fr"), null);
});

test("each class keeps the page it reached", async () => {
  const id = await course({ classIds: [classes["3e"], classes["1A"]] }, 3);
  const { version } = (await getReadingCourse(teacher(), id, "fr"))!;
  await saveProgress(teacher(), { courseId: id, classId: classes["3e"], page: 2 });
  await saveProgress(teacher(), { courseId: id, classId: null, page: 99 });
  const read = (await getReadingCourse(teacher(), id, "fr"))!;
  assert.equal(read.classes.find((c) => c.name === "3e")?.lastPage, 2);
  assert.equal(read.classes.find((c) => c.name === "1A")?.lastPage, 1);
  assert.equal(read.lastPage, 3);
  // Reading is no change: devices need not download it again.
  assert.equal(read.version, version);
  await updateCourse(teacher(), id, filing());
  const after = (await getReadingCourse(teacher(), id, "fr"))!;
  assert.deepEqual(after.classes.map((c) => [c.name, c.lastPage]), [["3e", 2]]);
});

test("a course is chosen for one of the teacher's own lessons", async () => {
  const id = await course();
  const slot = { classId: classes["1A"], subjectId: maths, date: "2027-01-11", startTime: "10:00" };
  assert.deepEqual(await pickCourse(teacher(), { ...slot, courseId: id }), { ok: true });
  // The class is now one of the course's: its page can be kept.
  const read = await getReadingCourse(teacher(), id, "fr");
  assert.equal(read?.classes.length, 2);
  assert.deepEqual(await pickCourse(teacher(), { ...slot, startTime: "15:00", courseId: id }), { error: "invalid" });
  assert.deepEqual(await pickCourse(colleague(), { ...slot, courseId: id }), { error: "gone" });
  assert.deepEqual(await pickCourse(teacher(), { ...slot, courseId: null }), { ok: true });
  assert.equal(await prisma.coursePick.count({ where: { courseId: id } }), 0);
});

test("a deleted course comes back whole, and only its teacher sees it in the trash", async () => {
  const id = await course({ shared: true });
  const files = await prisma.coursePage.findMany({ where: { courseId: id }, select: { fileId: true } });
  const used = await usedBytes(teacher().staffId);
  assert.equal(await trashCourse(teacher(), id), true);
  assert.equal(await getReadingCourse(people.pupil, id, "fr"), null);
  assert.equal(await usedBytes(teacher().staffId), used - JPEG.length * 2);

  const mine = (await listTrash(teacher())).filter((i) => i.kind === "course");
  assert.equal(mine.length, 1);
  assert.equal((await listTrash(people.principal)).filter((i) => i.kind === "course").length, 0);
  assert.deepEqual(await restoreItem(people.principal, mine[0].id), { error: "gone" });

  // Old enough to be swept, but the trash still refers to them.
  const ids = files.map((f) => f.fileId);
  await prisma.storedFile.updateMany({ where: { id: { in: ids } }, data: { createdAt: new Date("2026-01-01") } });
  await sweepFiles();
  assert.equal(await prisma.storedFile.count({ where: { id: { in: ids } } }), 2);

  assert.ok("item" in (await restoreItem(teacher(), mine[0].id)));
  const back = await getReadingCourse(people.pupil, id, "fr");
  assert.equal(back?.pages.length, 2);

  // Erased from the trash: the files go with it.
  await trashCourse(teacher(), id);
  await prisma.trashItem.deleteMany({ where: { entityId: id } });
  await sweepFiles();
  assert.equal(await prisma.storedFile.count({ where: { id: { in: ids } } }), 0);
});

test("the courses never fill the database, nor one teacher the briefcase", async () => {
  const made = await createCourse(teacher(), "pdf", filing());
  assert.ok("id" in made);
  const send = () => addPage(teacher(), made.id, { position: 1, ...A4 }, JPEG);
  const file = await prisma.storedFile.create({
    data: { establishmentId: school, mime: "image/jpeg", size: MAX_TOTAL_BYTES, data: JPEG },
  });
  assert.deepEqual(await send(), { error: "storage_full" });
  await prisma.storedFile.delete({ where: { id: file.id } });
  await prisma.course.update({ where: { id: made.id }, data: { size: MAX_TEACHER_BYTES } });
  assert.deepEqual(await send(), { error: "file_quota" });
  await prisma.course.update({ where: { id: made.id }, data: { size: 0 } });
  assert.deepEqual(await send(), { ok: true });
});

test("a course sent halfway is cleaned up a day later", async () => {
  const made = await createCourse(teacher(), "pdf", filing());
  assert.ok("id" in made);
  await prisma.course.update({ where: { id: made.id }, data: { createdAt: new Date("2026-01-01") } });
  assert.ok("id" in (await createCourse(teacher(), "pdf", filing())));
  assert.equal(await prisma.course.count({ where: { id: made.id } }), 0);
});
