/* What the school puts on a document, and for whom: npm run test:db. */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { SessionProfile, UserRole } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { getOtherStamps } from "@/lib/school-stamps";
import { takeSchoolStamps } from "@/lib/signatures";
import { assertTestDatabase, emptyTestDatabase } from "@/lib/test-database";

assertTestDatabase();

const png = (name: string) => new Uint8Array(Buffer.from(name));
let school: string;

async function person(role: UserRole, granted: boolean, staffId: string | null = null) {
  const user = await prisma.user.create({
    data: {
      establishmentId: school,
      role,
      passwordHash: "x",
      staffId,
      ...(granted && { sealGrant: { create: {} } }),
    },
  });
  return { id: user.id, establishmentId: school, role, staffId } as SessionProfile;
}
const take = async (
  profile: SessionProfile,
  document: Parameters<typeof takeSchoolStamps>[2],
  mainTeacherId: string | null = null
) => {
  const marks = await takeSchoolStamps(profile, { mainTeacherId }, document, "x", {});
  return [marks.seal, marks.signature, ...marks.others].map((b) => b?.toString() ?? "-");
};

before(async () => {
  await emptyTestDatabase();
  school = (await prisma.establishment.create({ data: { name: "École" } })).id;
  const other = (await prisma.establishment.create({ data: { name: "Autre" } })).id;
  await prisma.schoolStamp.createMany({
    data: [
      { establishmentId: school, kind: "seal", data: png("seal") },
      { establishmentId: school, kind: "signature", data: png("signature") },
    ],
  });
  await prisma.principalStamp.createMany({
    data: [
      { establishmentId: school, name: "Nom", data: png("both"), onHonourRolls: false, createdAt: new Date(1) },
      { establishmentId: school, name: "B", data: png("report"), onCertificates: false, createdAt: new Date(2) },
      { establishmentId: school, name: "C", data: png("certificate"), onReportCards: false, onSchoolCards: false, createdAt: new Date(3) },
      { establishmentId: other, name: "D", data: png("elsewhere") },
    ],
  });
});
after(() => prisma.$disconnect());

test("each document carries the stamps chosen for it", async () => {
  const principal = await person("direction", false);
  const report = ["seal", "signature", "both", "report"];
  assert.deepEqual(await take(principal, "report_card"), report);
  assert.deepEqual(await take(principal, "class_report_cards"), report);
  assert.deepEqual(await take(principal, "certificate"), ["seal", "signature", "both", "certificate"]);
  // No room for the signature.
  assert.deepEqual(await take(principal, "school_cards"), ["seal", "-", "both", "report"]);
  assert.deepEqual(
    (await getOtherStamps(school, "onHonourRolls")).map(String),
    ["report", "certificate"]
  );
});

test("a teacher signs for the principal in their own class only, once entrusted", async () => {
  const staff = await prisma.staff.create({
    data: { establishmentId: school, firstName: "A", lastName: "B", position: "x" },
  });
  const teacher = await person("enseignant", true, staff.id);
  assert.deepEqual(await take(teacher, "class_report_cards", staff.id), ["seal", "signature", "both", "report"]);
  assert.deepEqual(await take(teacher, "report_card", "someone-else"), ["-", "-"]);
  await prisma.sealGrant.deleteMany({ where: { userId: teacher.id } });
  assert.deepEqual(await take(teacher, "class_report_cards", staff.id), ["-", "-"]);
});

test("families get the report card without them, and every use is recorded", async () => {
  const before = await prisma.auditLog.count({ where: { action: "use_seal" } });
  for (const role of ["parent", "eleve"] as const) {
    assert.deepEqual(await take(await person(role, true), "report_card"), ["-", "-"]);
  }
  assert.equal(await prisma.auditLog.count({ where: { action: "use_seal" } }), before);
  await take(await person("censeur", true), "report_card");
  assert.equal(await prisma.auditLog.count({ where: { action: "use_seal" } }), before + 1);
});
