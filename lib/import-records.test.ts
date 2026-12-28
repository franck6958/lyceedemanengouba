/* Lists of students and staff brought in from a file: npm run test:db. */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { importStaffRows, importStudentRows } from "@/lib/import-records";
import { prisma } from "@/lib/prisma";
import { assertTestDatabase, emptyTestDatabase } from "@/lib/test-database";

assertTestDatabase();
let school: string;

const add = (...rows: Record<string, string | undefined>[]) => importStudentRows(school, rows);
const why = (r: { errors: { message: string }[] }) => r.errors.map((e) => e.message);
const classOf = async (lastName: string) =>
  (await prisma.enrollment.findMany({
    where: { student: { establishmentId: school, lastName } },
    select: { class: { select: { name: true } } },
  })).map((e) => e.class.name);

before(async () => {
  await emptyTestDatabase();
  school = (await prisma.establishment.create({ data: { name: "Test" } })).id;
  const [fr, en] = await Promise.all(
    (["FR", "EN"] as const).map((code) =>
      prisma.section.create({ data: { establishmentId: school, code, nameFr: code, nameEn: code } })
    )
  );
  const year = await prisma.schoolYear.create({
    data: {
      establishmentId: school, label: "2026-2027", isCurrent: true,
      startDate: new Date("2026-09-07"), endDate: new Date("2027-07-30"),
    },
  });
  await prisma.class.createMany({
    data: [["1ère A Esp", fr.id], ["1ère A", fr.id], ["Club", fr.id], ["Club", en.id]].map(
      ([name, sectionId]) => ({
        establishmentId: school, schoolYearId: year.id, sectionId, name, level: name, capacity: 60,
      })
    ),
  });
});
after(() => prisma.$disconnect());

test("brothers and sisters share one guardian", async () => {
  const child = (firstName: string, guardianName: string, guardianPhone: string) => ({
    lastName: "Nkolo", firstName, className: "1ere a espagnol", guardianName, guardianPhone,
  });
  const r = await add(
    child("Jean", "NKOLO Paul", "699 00 00 01"),
    child("Anne", "Paul Nkolo", "+237 699000001"),
    // The same telephone, but the mother.
    child("Luc", "EBOA Marie", "699000001")
  );
  assert.deepEqual([r.created, why(r)], [3, []]);
  // And from a later file.
  assert.equal((await add(child("Rose", "Nkolo Paul", "699000001"))).created, 1);
  const guardians = await prisma.guardian.findMany({
    where: { establishmentId: school },
    select: { lastName: true, _count: { select: { students: true } } },
    orderBy: { lastName: "asc" },
  });
  assert.deepEqual(guardians.map((g) => [g.lastName, g._count.students]), [["EBOA", 1], ["NKOLO", 3]]);
  assert.deepEqual(await classOf("Nkolo"), Array(4).fill("1ère A Esp"));
});

test("without a number, two people of one name stay two", async () => {
  const child = (lastName: string) => ({ lastName, firstName: "Z", guardianName: "Homonyme Jean" });
  const r = await add(child("Un"), child("Deux"));
  assert.equal(r.created, 2);
  assert.deepEqual(r.warnings.map((w) => w.message), ["no_class", "no_class"]);
  assert.equal(await prisma.guardian.count({ where: { lastName: "Homonyme" } }), 2);
});

test("an unknown or doubtful class leaves no student behind", async () => {
  const before = await prisma.student.count();
  const r = await add(
    { lastName: "Perdu", firstName: "A", className: "1ère Z", guardianName: "Perdu B", guardianPhone: "699000009" },
    { lastName: "Doute", firstName: "A", className: "Club" }
  );
  assert.deepEqual(why(r), ["class_not_found:1ère Z", "class_ambiguous:Club"]);
  assert.deepEqual([r.created, r.skipped], [0, 2]);
  assert.equal(await prisma.student.count(), before);
  assert.equal(await prisma.guardian.count({ where: { phone: "699000009" } }), 0);
});

test("the same file sent twice adds nobody", async () => {
  const file = [
    { lastName: "Tamo", firstName: "Éric", dob: "2010-05-14", className: "1ère A" },
    { lastName: "Tamo", firstName: "Éric", dob: "2011-01-02", className: "1ère A" },
    { lastName: "Fotso", firstName: "Awa", matricule: "M-1", className: "1ère A" },
    { lastName: "Fotso", firstName: "Awa", matricule: "M-2", className: "1ère A" },
  ];
  assert.equal((await add(...file)).created, 4);
  const again = await add(...file);
  assert.equal(again.created, 0);
  assert.deepEqual(why(again), [
    "duplicate_person:Tamo Éric", "duplicate_person:Tamo Éric",
    "duplicate_matricule:M-1", "duplicate_matricule:M-2",
  ]);
  // The matricule came later: still the student who had none.
  assert.deepEqual(why(await add({ ...file[0], matricule: "M-9" })), ["duplicate_person:Tamo Éric"]);
});

test("staff are not added twice either, and nobody is changed", async () => {
  const file = [
    { lastName: "Mballa", firstName: "Alice", phone: "699111222", email: "a@example.com" },
    { lastName: "Mballa", firstName: "Alice", phone: "699111333" },
  ];
  assert.equal((await importStaffRows(school, file)).created, 2);
  const staff = await prisma.staff.findMany({ orderBy: { id: "asc" } });
  const again = await importStaffRows(school, [...file, { lastName: "Autre", firstName: "Nom", email: "A@example.com" }]);
  assert.deepEqual([again.created, again.skipped], [0, 3]);
  assert.deepEqual(await prisma.staff.findMany({ orderBy: { id: "asc" } }), staff);
});
