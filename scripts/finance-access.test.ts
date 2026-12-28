/*
 * Who gets in where, asked over HTTP to the running application: every page,
 * every API route and every server action, with real sessions.
 *
 *   npm run build, then npm start with DATABASE_URL on a "_test" database, then
 *   BASE_URL=http://localhost:3000 npm run test:access  (same DATABASE_URL)
 */
import assert from "node:assert/strict";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { encode } from "next-auth/jwt";
import type { UserRole } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { assertTestDatabase } from "@/lib/test-database";

assertTestDatabase();
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const COOKIE = "authjs.session-token";
const PASSWORD_HASH = "access-test";
const ROLES: UserRole[] = [
  "super_admin", "direction", "censeur", "enseignant",
  "inspecteur", "eleve", "parent", "intendant",
];
const cookies = {} as Record<UserRole, string>;
const ids = {} as Record<UserRole, string>;
let establishmentId: string;

/** A session cookie; `role` is what it claims, which may be out of date. */
async function session(id: string, role: UserRole) {
  const token = await encode({
    token: {
      sub: id, establishmentId, role, email: "x", sectionScope: null, staffId: null,
      studentId: null, guardianId: null, preferredLocale: "fr",
      credentialVersion: createHash("sha256").update(PASSWORD_HASH).digest("base64url"),
    },
    secret: process.env.AUTH_SECRET!,
    salt: COOKIE,
  });
  return `${COOKIE}=${token}`;
}
const get = (path: string, cookie: string, init: RequestInit = {}) =>
  fetch(BASE + path, { redirect: "manual", ...init, headers: { cookie, ...init.headers } });

/** Many at a time, but not all: the server is a small one. */
async function each<T>(items: T[], work: (item: T) => Promise<void>) {
  const left = [...items];
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      for (let item = left.shift(); item !== undefined; item = left.shift()) await work(item);
    })
  );
}

/** An amount, not the word: every page carries the texts of the site. */
const AMOUNT = /\d\u00a0FCFA|REC-\d/;

const address = (file: string) =>
  file
    .replaceAll("\\", "/")
    .replace(/^app/, "")
    .replace(/\/(page|route)\.tsx?$/, "")
    .replace(/\/\([^)]+\)/g, "")
    .replace("[locale]", "fr")
    .replace(/\[\.\.\.\w+\]|\[\w+\]/g, "unknown");
const files = (folder: string) =>
  readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((name) => /(^|[\\/])(page\.tsx|route\.ts)$/.test(name))
    .map((name) => address(`${folder}/${name}`));
const pages = files("app/[locale]");
const apis = files("app/api");

before(async () => {
  establishmentId = (await prisma.establishment.findFirstOrThrow({ orderBy: { createdAt: "asc" } })).id;
  for (const role of ROLES) {
    const user = await prisma.user.create({
      data: {
        establishmentId, role, email: `access-${role}-${randomUUID()}@example.test`,
        passwordHash: PASSWORD_HASH,
        ...(role === "inspecteur"
          ? { inspectorAccess: { create: { startsOn: new Date("2026-01-01") } } }
          : {}),
      },
    });
    ids[role] = user.id;
    cookies[role] = await session(user.id, role);
  }
});
after(() => prisma.$disconnect());

/** What the bursar may open: their space, their account, their conversations,
 *  the announcements for them, public pages, and receipts (404 here: this one
 *  does not exist). */
const OPEN =
  /^\/fr(\/(intendance|account|messages|me\/announcements|login|guide|c|v|receipts)(\/.*)?)?$/;

test("the bursar gets a 403 on every other page and file", async () => {
  const closed = pages.filter((p) => !OPEN.test(p) && p !== "/fr/dashboard");
  assert.ok(closed.length > 60, `${closed.length} pages found`);
  await each(closed, async (path) => {
    assert.equal((await get(path, cookies.intendant)).status, 403, path);
  });
  const home = await get("/fr/dashboard", cookies.intendant);
  assert.equal(home.status, 307);
  assert.match(home.headers.get("location")!, /\/fr\/intendance$/);
  assert.equal((await get("/fr/account", cookies.intendant)).status, 200);
  const space = await get("/fr/intendance", cookies.intendant);
  assert.equal(space.status, 200);
  assert.match(await space.text(), AMOUNT);
});

test("a cookie from before the role changed opens nothing more", async () => {
  // The proxy believes this one; the database does not.
  const stale = await session(ids.intendant, "direction");
  const closed = pages.filter((p) => !OPEN.test(p) && p !== "/fr/dashboard");
  await each(closed, async (path) => {
    const answer = await get(path, stale);
    // 307: an old address, or a page sending the user back to their home.
    if ([307, 403, 404].includes(answer.status)) return;
    // Already loading: the refusal takes the place of the page.
    assert.equal(answer.status, 200, path);
    assert.match(await answer.text(), /Accès refusé|HTTP_ERROR_FALLBACK;40[34]/, path);
  });
  const teacher = await get("/fr/intendance", await session(ids.enseignant, "intendant"));
  const body = await teacher.text();
  assert.match(body, /Accès refusé|HTTP_ERROR_FALLBACK;403/);
  assert.doesNotMatch(body, AMOUNT);
});

/** Not about the school: signing in, own language, reports on the pages' rules,
 *  callbacks with their own key; and the bursar's own, tested below. */
const OTHER_APIS =
  /^\/api\/(auth|cron|csp-report|language|payments|intendance|messages|notifications)\b/;

test("the bursar gets a 403 on every API route of the school", async () => {
  await each(apis.filter((p) => !OTHER_APIS.test(p)), async (path) => {
    const file = `app${path.replace(/unknown/g, "[id]")}/route.ts`;
    const source = readFileSync(file, "utf8");
    for (const method of ["GET", "POST"].filter((m) => source.includes(`function ${m}(`))) {
      const query = path === "/api/profile-photo" ? `?user=${ids.direction}` : "?q=martin";
      const answer = await get(path + query, cookies.intendant, {
        method,
        ...(method === "POST" ? { body: "{}" } : {}),
      });
      // 404: looked for first, and nothing by that name.
      const expected = path.startsWith("/api/student-photo") ? [403, 404] : [403];
      assert.ok(expected.includes(answer.status), `${method} ${path}: ${answer.status}`);
    }
  });
});

test("the bursar reads their own conversations and announcements, no others", async () => {
  const thread = (people: string[], body: string) =>
    prisma.thread.create({
      data: {
        establishmentId, subject: "Test", createdById: people[0],
        participants: { create: people.map((userId) => ({ userId })) },
        messages: { create: { authorId: people[0], body } },
      },
    });
  const mine = await thread([ids.direction, ids.intendant], "POUR-INTENDANT");
  const other = await thread([ids.direction, ids.enseignant], "POUR-ENSEIGNANT");
  const [forAll, forBursar, forTeachers] = await Promise.all(
    [["ANNONCE-TOUS", null], ["ANNONCE-INTENDANT", "intendant"], ["ANNONCE-ENSEIGNANTS", "enseignant"]].map(
      ([title, role]) =>
        prisma.announcement.create({
          data: { establishmentId, title: title!, body: "x", role: role as UserRole | null },
        })
    )
  );
  const text = async (path: string) => (await get(path, cookies.intendant)).text();
  assert.match(await text(`/fr/messages/${mine.id}`), /POUR-INTENDANT/);
  assert.doesNotMatch(await text(`/fr/messages/${other.id}`), /POUR-ENSEIGNANT/);
  assert.equal((await get(`/api/messages/${mine.id}/status`, cookies.intendant)).status, 200);
  assert.equal((await get(`/api/messages/${other.id}/status`, cookies.intendant)).status, 404);
  const page = await text("/fr/me/announcements");
  assert.match(page, /ANNONCE-TOUS/);
  assert.match(page, /ANNONCE-INTENDANT/);
  assert.doesNotMatch(page, /ANNONCE-ENSEIGNANTS/);
  const bell = await text("/api/notifications/unread");
  assert.match(bell, /POUR-INTENDANT/);
  assert.match(bell, /ANNONCE-INTENDANT/);
  assert.doesNotMatch(bell, /ENSEIGNANT/);
  await prisma.announcement.deleteMany({
    where: { id: { in: [forAll.id, forBursar.id, forTeachers.id] } },
  });
  await prisma.thread.deleteMany({ where: { id: { in: [mine.id, other.id] } } });
});

test("nobody but the administration and the bursar opens the bursar's space", async () => {
  const student = await prisma.student.findFirstOrThrow({ where: { establishmentId } });
  const space = pages
    .filter((p) => p.startsWith("/fr/intendance"))
    .map((p) => p.replace("unknown", student.id));
  assert.ok(space.length >= 5, `${space.length} pages`);
  for (const role of ROLES) {
    const allowed = ["super_admin", "direction", "intendant"].includes(role);
    for (const path of space) {
      assert.equal((await get(path, cookies[role])).status, allowed ? 200 : 403, `${role} ${path}`);
    }
  }
  assert.equal((await get("/fr/intendance", "")).status, 307, "signed out");
});

test("an account left with the retired secretariat role opens nothing", async () => {
  // Even one that nobody closed: open in the database, with a valid cookie.
  const user = await prisma.user.create({
    data: {
      establishmentId, role: "secretariat", email: `access-old-${randomUUID()}@example.test`,
      passwordHash: PASSWORD_HASH,
    },
  });
  const cookie = await session(user.id, "secretariat");
  const student = await prisma.student.findFirstOrThrow({ where: { establishmentId } });
  assert.equal((await get("/api/search?q=martin", cookie)).status, 401);
  for (const path of ["/fr/dashboard", "/fr/students", `/fr/students/${student.id}`, "/fr/fees"]) {
    const body = await (await get(path, cookie)).text();
    assert.doesNotMatch(body, AMOUNT, path);
    assert.ok(!body.includes(student.matricule), path);
  }
  const { status } = await get("/fr/intendance", cookie);
  assert.ok([307, 403].includes(status), `${status}`);
});

test("only the bursar's office and the family open a receipt", async () => {
  const payment = await prisma.payment.findFirst({ where: { establishmentId } });
  if (!payment) return;
  assert.equal((await get(`/fr/receipts/${payment.id}`, cookies.censeur)).status, 403);
  assert.equal((await get(`/fr/receipts/${payment.id}`, cookies.enseignant)).status, 403);
  assert.equal((await get(`/fr/receipts/${payment.id}`, cookies.intendant)).status, 200);
  const student = await (await get(`/fr/students/${payment.studentId}`, cookies.censeur)).text();
  assert.doesNotMatch(student, AMOUNT);
});

test("a pupil sees no fees anywhere, their parent does", async () => {
  const { student, class: klass, schoolYearId } = await prisma.enrollment.findFirstOrThrow({
    where: {
      schoolYear: { isCurrent: true },
      student: { establishmentId, userLink: null },
    },
    include: { student: true, class: true },
  });
  const guardian = await prisma.guardian.create({
    data: {
      establishmentId, firstName: "A", lastName: "TEST",
      students: { create: { studentId: student.id, relationship: "Mère" } },
    },
  });
  const account = async (role: UserRole, link: object) => {
    const user = await prisma.user.create({
      data: { establishmentId, role, passwordHash: PASSWORD_HASH, ...link },
    });
    return session(user.id, role);
  };
  const pupil = await account("eleve", { studentId: student.id });
  const parent = await account("parent", { guardianId: guardian.id });
  const payment = await prisma.payment.create({
    data: {
      establishmentId, studentId: student.id, schoolYearId, amount: 1000, method: "cash",
      receiptNumber: `REC-${randomUUID()}`, cashDay: new Date("2026-12-01"),
    },
  });
  await prisma.feeSchedule.create({
    data: { establishmentId, schoolYearId, classId: klass.id, category: "TEST-FRAIS", amount: 98765 },
  });

  // What is left to pay, whatever the space between the digits.
  const OWED = /97\s765/;
  const home = await (await get("/fr/dashboard", pupil)).text();
  assert.ok(home.includes("/me/results"), "the pupil's home is drawn");
  assert.doesNotMatch(home, OWED);
  assert.ok(!home.includes("/me/fees"));
  const fees = await (await get("/fr/me/fees", pupil)).text();
  assert.doesNotMatch(fees, OWED);
  assert.ok(!fees.includes("TEST-FRAIS"));
  assert.equal((await get(`/fr/receipts/${payment.id}`, pupil)).status, 403);

  assert.match(await (await get("/fr/dashboard", parent)).text(), OWED);
  assert.match(await (await get("/fr/me/fees", parent)).text(), /TEST-FRAIS/);
  assert.equal((await get(`/fr/receipts/${payment.id}`, parent)).status, 200);
});

type Manifest = {
  node: Record<
    string,
    { exportedName?: string; filename?: string; workers: Record<string, unknown> }
  >;
};
/** Their own account; and what is theirs to do. */
const OWN =
  /\(auth\)|\/account\/|lib\/auth\/actions|lib\/notifications\/actions|me\/notifications/;
const THEIRS = [
  "recordPayment", "requestCancellation", "remindParents", "recordTransfer", "closeDay", "initiateMobileMoneyPayment",
  "sendNotice", "createThread", "postMessage", "markRead",
];

test("the bursar cannot run any action of the school, from any page", async () => {
  const { node } = JSON.parse(
    readFileSync(".next/server/server-reference-manifest.json", "utf8")
  ) as Manifest;
  const actions = Object.entries(node).filter(
    ([, a]) => !OWN.test(a.filename ?? "") && !THEIRS.includes(a.exportedName!)
  );
  assert.ok(actions.length > 60, `${actions.length} actions`);
  // The proxy lets this cookie reach the action, which asks the database.
  const stale = await session(ids.intendant, "direction");
  const call = (id: string, path: string, cookie: string) =>
    get(path, cookie, {
      method: "POST",
      headers: { "Next-Action": id, "Content-Type": "text/plain;charset=UTF-8" },
      body: "[]",
    });
  const ran: string[] = [];
  await each(actions, async ([id, { exportedName, filename, workers }]) => {
    const page = address(`${Object.keys(workers)[0]}.tsx`);
    const name = `${filename} ${exportedName}`;
    const own = await call(id, page, cookies.intendant);
    if (own.status !== 403) ran.push(`${name}: ${own.status}`);
    const old = await call(id, page, stale);
    if (old.status !== 403) {
      ran.push(`${name} (old cookie): ${old.status} ${(await old.text()).slice(0, 160)}`);
    }
    // Asked from a page that does not have it, Next.js answers "{}" when the
    // page that does refuses.
    const other = await call(id, "/fr/intendance", cookies.intendant);
    if (other.status !== 403 && (await other.text()) !== "{}") {
      ran.push(`${name} (from their space): ${other.status}`);
    }
  });
  assert.deepEqual(ran, []);
  assert.equal(await prisma.auditLog.count({ where: { actorUserId: ids.intendant, action: { not: "print" } } }), 0);
});

test("each other role gets a 403 from every action of the bursar's space", async () => {
  const { node } = JSON.parse(
    readFileSync(".next/server/server-reference-manifest.json", "utf8")
  ) as Manifest;
  const actions = Object.entries(node).filter(([, a]) =>
    /intendance[\\/]actions/.test(a.filename ?? "")
  );
  assert.ok(actions.length >= 6, `${actions.length} actions`);
  // The administration decides but does not take money in.
  const refused = (role: UserRole, name: string) =>
    ["super_admin", "direction"].includes(role)
      ? ["recordPayment", "requestCancellation", "recordTransfer", "closeDay"].includes(name)
      : role !== "intendant";
  for (const role of ROLES) {
    for (const [id, { exportedName }] of actions) {
      if (!refused(role, exportedName!)) continue;
      // From a page of their own: the action itself has to refuse.
      const answer = await get("/fr/account", cookies[role], {
        method: "POST",
        headers: { "Next-Action": id, "Content-Type": "text/plain;charset=UTF-8" },
        body: "[]",
      });
      const body = await answer.text();
      assert.ok(answer.status === 403 || body === "{}", `${role} ${exportedName}: ${answer.status}`);
    }
  }
});

test("an expense and its proof: written by the bursar, read by them and the administration", async () => {
  const send = (cookie: string, file: Blob, name: string, amount = 1500) => {
    const form = new FormData();
    form.set("expense", JSON.stringify({
      expense: {
        category: "supplies", beneficiary: `TEST ${randomUUID()}`, reason: "Test d'accès",
        amount, method: "cash",
      },
      request_key: randomUUID(),
      again: false,
    }));
    form.set("proof", file, name);
    return get("/api/intendance/expenses", cookie, { method: "POST", body: form });
  };
  const pdf = new Blob(["%PDF-1.4 test"]);
  assert.equal((await send("", pdf, "a.pdf")).status, 401);
  for (const role of ROLES.filter((r) => r !== "intendant")) {
    assert.equal((await send(cookies[role], pdf, "a.pdf")).status, 403, role);
  }
  assert.equal((await send(cookies.intendant, new Blob(["<html>"]), "a.pdf")).status, 415);
  assert.equal((await send(cookies.intendant, pdf, "a.pdf", 0)).status, 400);
  const large = new Blob(["%PDF", new Uint8Array(3_500_000)]);
  const saved = await send(cookies.intendant, large, "reçu été.pdf");
  assert.equal(saved.status, 200, await saved.clone().text());
  const { expense } = await saved.json();
  const { proofId, recordedByUserId } = await prisma.expense.findUniqueOrThrow({ where: { id: expense.id } });
  assert.equal(recordedByUserId, ids.intendant);
  const path = `/api/intendance/proofs/${proofId}`;
  assert.equal((await get(path, "")).status, 401);
  for (const role of ROLES) {
    const allowed = ["super_admin", "direction", "intendant"].includes(role);
    const answer = await get(path, cookies[role]);
    assert.equal(answer.status, allowed ? 200 : 403, role);
    if (allowed) assert.equal((await answer.arrayBuffer()).byteLength, large.size);
  }
});

test("a photo is for those who know the student, the bursar included", async () => {
  const student = await prisma.student.findFirstOrThrow({ where: { establishmentId } });
  const ask = async (role: UserRole) =>
    (await get(`/api/student-photo/${student.id}`, cookies[role])).status;
  assert.ok([200, 404].includes(await ask("intendant")));
  assert.equal(await ask("parent"), 403);
  assert.equal(await ask("enseignant"), 403);
});

test("a Mobile Money confirmation sent twice makes one numbered receipt", async () => {
  const enrollment = await prisma.enrollment.findFirstOrThrow({
    where: { student: { establishmentId }, schoolYear: { isCurrent: true } },
  });
  const externalRef = `MOMO-${randomUUID()}`;
  const { id } = await prisma.mobileMoneyTransaction.create({
    data: {
      establishmentId, externalRef, amount: 1234, phone: "600000000", provider: "test",
      studentId: enrollment.studentId, schoolYearId: enrollment.schoolYearId,
    },
  });
  const signed = (text: string) =>
    createHmac("sha256", process.env.MOMO_WEBHOOK_SECRET!).update(text).digest("hex");
  // Without the sum, or with another one: no receipt.
  for (const wrong of [{}, { amount: null }, { amount: "" }, { amount: 1 }]) {
    const text = JSON.stringify({ externalRef, status: "success", ...wrong });
    const answer = await get("/api/payments/momo", "", {
      method: "POST", body: text, headers: { "x-momo-signature": signed(text) },
    });
    assert.equal(answer.status, 422, text);
  }
  const body = JSON.stringify({ externalRef, status: "success", amount: 1234, currency: "XAF" });
  const signature = signed(body);
  const send = (sign: string) =>
    get("/api/payments/momo", "", { method: "POST", body, headers: { "x-momo-signature": sign } });
  assert.equal((await send("0".repeat(64))).status, 401);
  const answers = await Promise.all([send(signature), send(signature), send(signature)]);
  assert.deepEqual(answers.map((a) => a.status), [200, 200, 200]);
  const payments = await prisma.payment.findMany({ where: { reference: externalRef } });
  assert.equal(payments.length, 1);
  assert.match(payments[0].receiptNumber, /^REC-\d{4}-\d{6}$/);
  const { paymentId } = await prisma.mobileMoneyTransaction.findUniqueOrThrow({ where: { id } });
  assert.equal(paymentId, payments[0].id);
});

test("a disabled account is out at once", async () => {
  await prisma.user.update({ where: { id: ids.intendant }, data: { disabledAt: new Date() } });
  const answer = await get("/fr/intendance", cookies.intendant);
  assert.doesNotMatch(await answer.text(), AMOUNT);
  assert.equal((await get("/api/search?q=martin", cookies.intendant)).status, 401);
  await prisma.user.update({ where: { id: ids.intendant }, data: { disabledAt: null } });
});
