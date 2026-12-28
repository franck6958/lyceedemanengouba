/*
 * Attacks tried over HTTP on the running application:
 *
 *   npm run build, then npm start with DATABASE_URL on a "_test" database, then
 *   BASE_URL=http://localhost:3000 npm run test:security  (same DATABASE_URL and
 *   AUTH_SECRET)
 */
import assert from "node:assert/strict";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { after, before, mock, test } from "node:test";
import bcrypt from "bcryptjs";
import { encode } from "next-auth/jwt";
import type { UserRole } from "@/lib/generated/prisma/client";
import { codeAt } from "@/lib/auth/totp";
import { cardUrl } from "@/lib/card-token";
import { prisma } from "@/lib/prisma";
import { assertTestDatabase } from "@/lib/test-database";

assertTestDatabase();
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const COOKIE = "authjs.session-token";
const PASSWORD = "Bonjour2026";
const PASSWORD_HASH = bcrypt.hashSync(PASSWORD, 4);

let establishmentId: string;
let sectionId: string;
let schoolYearId: string;

before(async () => {
  const school = await prisma.establishment.create({ data: { name: `Sécurité ${randomUUID()}` } });
  establishmentId = school.id;
  sectionId = (
    await prisma.section.create({
      data: { establishmentId, code: "FR", nameFr: "Francophone", nameEn: "French" },
    })
  ).id;
  schoolYearId = (
    await prisma.schoolYear.create({
      data: {
        establishmentId, label: "2026-2027", isCurrent: true,
        startDate: new Date("2026-09-01"), endDate: new Date("2027-07-31"),
      },
    })
  ).id;
});
after(async () => {
  await prisma.$disconnect();
});

const account = (role: UserRole, more: object = {}) =>
  prisma.user.create({
    data: {
      establishmentId, role, passwordHash: PASSWORD_HASH,
      email: `security-${randomUUID()}@example.test`, ...more,
    },
  });

/** The cookie the site gives when this account signs in. */
async function sessionToken(user: { id: string; role: UserRole }) {
  return encode({
    token: {
      sub: user.id, establishmentId, role: user.role, email: "x", sectionScope: null,
      staffId: null, studentId: null, guardianId: null, preferredLocale: "fr",
      credentialVersion: createHash("sha256").update(PASSWORD_HASH).digest("base64url"),
    },
    secret: process.env.AUTH_SECRET!,
    salt: COOKIE,
  });
}

/** A connection of its own for each run: mistakes are counted by connection. */
const HERE = { "x-forwarded-for": `run-${randomUUID()}` };
const get = (path: string, cookie: string, init: RequestInit = {}) =>
  fetch(BASE + path, { redirect: "manual", ...init, headers: { cookie, ...HERE, ...init.headers } });

/** Runs a server action the way the browser does. */
function act(name: string, path: string, cookie: string, ...args: unknown[]) {
  const { node } = JSON.parse(
    readFileSync(".next/server/server-reference-manifest.json", "utf8")
  ) as { node: Record<string, { exportedName?: string }> };
  const id = Object.keys(node).find((key) => node[key].exportedName === name);
  assert.ok(id, name);
  return get(path, cookie, {
    method: "POST",
    headers: { "Next-Action": id, "Content-Type": "text/plain;charset=UTF-8" },
    body: JSON.stringify(args),
  });
}

test("a session that has ended stays ended, however its cookie is written", async () => {
  const user = await account("direction");
  const token = await sessionToken(user);
  // The same value once decoded, but not the same text.
  const disguised = `%${token.charCodeAt(0).toString(16)}${token.slice(1)}`;
  const search = async (value: string) =>
    (await get("/api/search?q=martin", `${COOKIE}=${value}`)).status;
  assert.equal(await search(token), 200);
  assert.equal(await search(disguised), 200);

  await prisma.user.update({ where: { id: user.id }, data: { disabledAt: new Date() } });
  assert.equal(await search(token), 401, "closed account");
  assert.equal(await search(disguised), 401, "closed account, disguised cookie");

  await prisma.user.update({
    where: { id: user.id },
    data: { disabledAt: null, passwordHash: bcrypt.hashSync("Autre2026", 4) },
  });
  assert.equal(await search(token), 401, "changed password");
  assert.equal(await search(disguised), 401, "changed password, disguised cookie");
});

test("changing one's password keeps this session and ends the others", async () => {
  const user = await account("direction");
  const token = await sessionToken(user);
  const next = "Nouveau2027";
  const answer = await act("changePassword", "/fr/account", `${COOKIE}=${token}`, {
    currentPassword: PASSWORD, newPassword: next, confirmPassword: next,
  });
  const renewed = answer.headers
    .getSetCookie()
    .findLast((c) => c.startsWith(`${COOKIE}=ey`))
    ?.split(";")[0];
  assert.ok(renewed, "a new cookie");
  const body = await answer.text();
  assert.match(body, /"success":true/);
  // The page drawn again in the same answer is theirs, not the sign-in page.
  assert.ok(body.includes(user.email!), "their account page");
  assert.doesNotMatch(body, /NEXT_REDIRECT/);
  assert.equal((await get("/api/search?q=martin", renewed)).status, 200);
  assert.equal((await get("/api/search?q=martin", `${COOKIE}=${token}`)).status, 401);
});

async function signIn(email: string, password: string, headers: Record<string, string> = {}) {
  const start = await fetch(`${BASE}/api/auth/csrf`);
  const { csrfToken } = (await start.json()) as { csrfToken: string };
  const answer = await fetch(`${BASE}/api/auth/callback/credentials`, {
    method: "POST",
    redirect: "manual",
    headers: { ...HERE, ...headers, cookie: start.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ") },
    body: new URLSearchParams({ csrfToken, email, password }),
  });
  return answer.headers.getSetCookie().some((c) => c.startsWith(`${COOKIE}=ey`));
}

test("passwords tried all at once lock the account like the others", async () => {
  const user = await account("enseignant");
  await Promise.all(Array.from({ length: 12 }, (_, i) => signIn(user.email!, `Mauvais${i}00`)));
  const { lockedUntil } = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  assert.ok(lockedUntil && lockedUntil > new Date(), "locked");
  assert.equal(await signIn(user.email!, PASSWORD), false, "even with the right password");
});

test("a few mistakes do not lock, and signing in forgets them", async () => {
  const user = await account("enseignant");
  for (let i = 0; i < 4; i++) assert.equal(await signIn(user.email!, `Mauvais${i}00`), false);
  assert.equal(await signIn(user.email!, PASSWORD), true);
  const found = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  assert.equal(found.failedLoginAttempts, 0);
  assert.equal(found.lockedUntil, null);
});

test("the right password is not refused because another sign-in clears the mistakes", async () => {
  const user = await account("direction");
  const setMistakes = (failedLoginAttempts: number) =>
    prisma.user.update({ where: { id: user.id }, data: { failedLoginAttempts } });
  let done = false;
  const others = (async () => {
    while (!done) {
      await setMistakes(4);
      await setMistakes(0);
    }
  })();
  try {
    for (let i = 0; i < 25; i++) assert.equal(await signIn(user.email!, PASSWORD), true, `sign-in ${i}`);
  } finally {
    done = true;
    await others;
  }
});

test("a teacher only grades the pupils of the class they teach", async () => {
  const staff = await prisma.staff.create({
    data: { establishmentId, firstName: "A", lastName: "PROF", position: "Enseignant" },
  });
  const subject = await prisma.subject.create({
    data: { establishmentId, sectionId, nameFr: "Maths", nameEn: "Maths" },
  });
  const classOf = (name: string) =>
    prisma.class.create({
      data: { establishmentId, sectionId, schoolYearId, name, level: name, capacity: 60 },
    });
  const [own, other] = [await classOf("6e A"), await classOf("6e B")];
  await prisma.staffAssignment.create({
    data: { staffId: staff.id, subjectId: subject.id, classId: own.id },
  });
  const pupilOf = (classId: string) =>
    prisma.student.create({
      data: {
        establishmentId, matricule: randomUUID(), firstName: "P", lastName: "ELEVE",
        enrollments: { create: { classId, schoolYearId } },
      },
    });
  const [mine, theirs] = [await pupilOf(own.id), await pupilOf(other.id)];
  const { sequences } = await prisma.term.create({
    data: {
      schoolYearId, sectionId, name: "T1", order: 1,
      sequences: { create: { name: "S1", order: 1 } },
    },
    include: { sequences: true },
  });
  const grade = { subjectId: subject.id, sequenceId: sequences[0].id };
  await prisma.grade.create({
    data: { ...grade, studentId: theirs.id, classId: other.id, score: 12 },
  });
  const teacher = await account("enseignant", { staffId: staff.id });
  const cookie = `${COOKIE}=${await sessionToken(teacher)}`;
  const save = (studentId: string, score: number) =>
    act("saveGrades", `/fr/grades/${own.id}/${grade.subjectId}/${grade.sequenceId}`, cookie, {
      class_id: own.id, subject_id: grade.subjectId, sequence_id: grade.sequenceId,
      grades: [{ student_id: studentId, score }],
    }).then((answer) => answer.text());
  const scoreOf = async (studentId: string) =>
    Number((await prisma.grade.findFirst({ where: { ...grade, studentId } }))?.score);

  assert.match(await save(mine.id, 15), /"success":true/);
  assert.equal(await scoreOf(mine.id), 15);
  await save(theirs.id, 1);
  assert.equal(await scoreOf(theirs.id), 12, "the grade given in the other class");
});

test("a teacher only sees the pupils of their classes", async () => {
  const mark = randomUUID().slice(0, 8);
  const newStaff = () =>
    prisma.staff.create({
      data: { establishmentId, firstName: "B", lastName: "PROF", position: "Enseignant" },
    });
  const [staff, newcomer] = [await newStaff(), await newStaff()];
  const subject = await prisma.subject.create({
    data: { establishmentId, sectionId, nameFr: "Histoire", nameEn: "History" },
  });
  const term = await prisma.term.create({
    data: { schoolYearId, sectionId, name: `T ${mark}`, order: 2 },
  });
  const classOf = async (name: string, more: object = {}) => {
    const klass = await prisma.class.create({
      data: {
        establishmentId, sectionId, schoolYearId, name: `${name} ${mark}`, level: name,
        capacity: 60, ...more,
      },
    });
    const pupil = await prisma.student.create({
      data: {
        establishmentId, matricule: randomUUID(), firstName: mark, lastName: `ELEVE${name}`,
        enrollments: { create: { classId: klass.id, schoolYearId } },
        sanctions: {
          create: { type: "warning", reason: `motif-${name}-${mark}`, date: new Date("2026-10-05") },
        },
      },
    });
    return { klass, pupil, user: await account("eleve", { studentId: pupil.id }) };
  };
  const taught = await classOf("TAUGHT");
  const main = await classOf("MAIN", { mainTeacherId: staff.id });
  const other = await classOf("OTHER");
  await prisma.staffAssignment.create({
    data: { staffId: staff.id, subjectId: subject.id, classId: taught.klass.id },
  });
  const signedIn = async (user: { id: string; role: UserRole }) =>
    `${COOKIE}=${await sessionToken(user)}`;
  const teacher = await signedIn(await account("enseignant", { staffId: staff.id }));
  const nobody = await signedIn(await account("enseignant", { staffId: newcomer.id }));
  const censeur = await signedIn(await account("censeur"));

  const page = async (cookie: string, path: string) => (await get(path, cookie)).text();
  /** What this account reaches of a class and its pupil, and what tells of them. */
  const seen = async (cookie: string, { klass, pupil, user }: typeof taught) => {
    const reads = (await page(cookie, `/fr/students/${pupil.id}`)).includes(`motif-${klass.level}-${mark}`);
    const status = async (path: string) => (await get(path, cookie)).status;
    const write = await act("saveRemark", `/fr/students/${pupil.id}`, cookie, {
      student_id: pupil.id, term_id: term.id, remark: "Essai",
    });
    await write.text();
    const remark = { studentId_termId: { studentId: pupil.id, termId: term.id } };
    const written = await prisma.reportCardRemark.count({ where: { studentId: pupil.id } });
    if (written) await prisma.reportCardRemark.delete({ where: remark });
    const sent = await act("createThread", "/fr/messages", cookie, {
      recipient_ids: [user.id], subject: "Essai", body: "Essai",
    });
    return {
      record: reads,
      card: await status(`/fr/students/${pupil.id}/report-card?termId=${term.id}`),
      roster: await status(`/fr/classes/${klass.id}/roster?format=xlsx`),
      class: (await page(cookie, `/fr/classes/${klass.id}`)).includes(klass.name),
      classes: (await page(cookie, "/fr/classes")).includes(klass.name),
      list: (await page(cookie, "/fr/students")).includes(`ELEVE${klass.level}`),
      search: (await page(cookie, `/api/search?q=${mark}`)).includes(pupil.id),
      classSearch: (await page(cookie, `/api/search?q=${mark}`)).includes(klass.id),
      sanctions: (await page(cookie, "/fr/discipline")).includes(`motif-${klass.level}-${mark}`),
      contact: (await page(cookie, "/fr/messages")).includes(user.id),
      message: /"success":true/.test(await sent.text()),
      remark: written === 1,
    };
  };
  const all = {
    record: true, card: 200, roster: 200, class: true, classes: true, list: true, search: true,
    classSearch: true, sanctions: true, contact: true, message: true, remark: true,
  };
  const none = {
    record: false, card: 404, roster: 404, class: false, classes: false, list: false, search: false,
    classSearch: false, sanctions: false, contact: false, message: false, remark: false,
  };
  assert.deepEqual(await seen(teacher, taught), all, "a class they teach");
  assert.deepEqual(await seen(teacher, main), all, "the class they are the main teacher of");
  assert.deepEqual(await seen(teacher, other), none, "another class");
  assert.deepEqual(await seen(nobody, taught), none, "no class yet");
  assert.deepEqual(await seen(censeur, other), all, "the censeur sees every class");

  // The lesson is given to someone else: the class goes with it.
  await prisma.staffAssignment.updateMany({
    where: { staffId: staff.id }, data: { staffId: newcomer.id },
  });
  assert.equal((await seen(teacher, taught)).record, false, "no longer theirs");
  assert.equal((await seen(nobody, taught)).record, true, "the newcomer's");
});

test("alerts are only sent to the push services of the browsers", async () => {
  const user = await account("eleve");
  const cookie = `${COOKIE}=${await sessionToken(user)}`;
  const save = (endpoint: string) =>
    act("savePushSubscription", "/fr/account", cookie, {
      endpoint, keys: { p256dh: "x".repeat(87), auth: "y".repeat(22) },
    });
  const bad = [
    "http://127.0.0.1:9/a", "https://169.254.169.254/latest", "https://example.com/x",
    "https://fcm.googleapis.com.example.com/x", "https://a@example.com/fcm.googleapis.com",
    "https://fcm.googleapis.com:8443/x", "pas une adresse",
  ];
  for (const endpoint of bad) await save(`${endpoint}#${user.id}`);
  assert.equal(await prisma.pushSubscription.count({ where: { userId: user.id } }), 0);
  const good = [
    "https://fcm.googleapis.com/fcm/send/", "https://web.push.apple.com/",
    "https://updates.push.services.mozilla.com/wpush/v2/", "https://db5p.notify.windows.com/w/?token=",
  ];
  for (const endpoint of good) await save(endpoint + randomUUID());
  assert.equal(await prisma.pushSubscription.count({ where: { userId: user.id } }), good.length);
});

test("scheduled tasks answer nobody but the scheduler", async () => {
  for (const path of ["/api/cron/fee-reminders", "/api/cron/teacher-attendance"]) {
    assert.equal((await get(path, "")).status, 401, path);
    const wrong = await get(path, "", { headers: { authorization: "Bearer undefined" } });
    assert.equal(wrong.status, 401, path);
  }
});

test("a failure of the database is not told to the browser", async () => {
  const user = await account("direction");
  const answer = await act(
    "removeClassSubject", "/fr/classes/none", `${COOKIE}=${await sessionToken(user)}`, "none", "none"
  );
  const body = await answer.text();
  assert.match(body, /"error":"unknown"/);
  assert.doesNotMatch(body, /prisma|invocation|constraint/i);
});

test("no page tells what the site is built with, and unknown files are not found", async () => {
  assert.equal((await get("/fr/login", "")).headers.get("x-powered-by"), null);
  for (const path of ["/.env", "/.env.local", "/package.json", "/robots.txt"]) {
    assert.equal((await get(path, "")).status, 404, path);
  }
});

test("a file of a conversation or a photo is asked for again each time", async () => {
  const user = await account("eleve");
  const cookie = `${COOKIE}=${await sessionToken(user)}`;
  await prisma.userPhoto.create({
    data: { userId: user.id, data: new Uint8Array([255, 216, 255, 1]) },
  });
  const thread = await prisma.thread.create({
    data: {
      establishmentId, subject: "x", createdById: user.id,
      participants: { create: { userId: user.id } },
      messages: { create: { authorId: user.id, body: "x" } },
    },
    include: { messages: true },
  });
  const file = await prisma.messageAttachment.create({
    data: {
      threadId: thread.id, messageId: thread.messages[0].id, uploaderId: user.id,
      name: "a.txt", mime: "text/plain", size: 1, data: new Uint8Array([65]),
    },
  });
  assert.match(
    (await get(`/api/messages/attachments/${file.id}`, cookie)).headers.get("content-security-policy")!,
    /sandbox/
  );
  for (const path of [`/api/messages/attachments/${file.id}`, "/api/profile-photo?v=1"]) {
    const first = await get(path, cookie);
    assert.equal(first.status, 200, path);
    assert.equal(first.headers.get("cache-control"), "private, no-cache", path);
    const etag = first.headers.get("etag");
    assert.ok(etag, path);
    const again = { headers: { "if-none-match": etag } };
    // Not sent twice; and not even confirmed to someone who has left.
    assert.equal((await get(path, cookie, again)).status, 304, path);
    assert.equal((await get(path, "", again)).status, 401, path);
  }
});

test("a session nobody uses ends, sooner for the administration", async () => {
  const HOUR = 3_600_000;
  const opens = async (role: UserRole, hours: number) => {
    const user = await account(role);
    mock.timers.enable({ apis: ["Date"], now: Date.now() - hours * HOUR });
    const token = await sessionToken(user);
    mock.timers.reset();
    const page = await get("/fr/account", `${COOKIE}=${token}`);
    const file = await get("/api/notifications/unread", `${COOKIE}=${token}`);
    assert.equal(page.status === 200, file.status === 200, `${role}: page and file agree`);
    return page.status === 200;
  };
  assert.equal(await opens("direction", 11), true);
  assert.equal(await opens("direction", 13), false);
  assert.equal(await opens("super_admin", 13), false);
  assert.equal(await opens("intendant", 13), false);
  assert.equal(await opens("enseignant", 24 * 6), true);
  assert.equal(await opens("enseignant", 24 * 8), false);
  assert.equal(await opens("parent", 24 * 20), true);
});

/** How the site writes down a connection (lib/auth/keyed-hash.ts). */
const sourceOf = (address: string) =>
  createHmac("sha256", process.env.AUTH_SECRET!).update(address).digest("base64url");
const signInFrom = (source: string, email: string, password: string) =>
  signIn(email, password, { "x-forwarded-for": source });
const journal = (entityId: string) =>
  prisma.auditLog
    .findMany({ where: { entityId, entityType: "user_account" }, orderBy: { createdAt: "asc" } })
    .then((rows) => rows.map((row) => row.action));

test("sign-ins, failures and locks are written in the journal, without address or password", async () => {
  const user = await account("direction");
  const source = `203.0.113.${Math.floor(Math.random() * 250)}`;
  assert.equal(await signInFrom(source, user.email!, "Mauvais000"), false);
  assert.equal(await signInFrom(source, user.email!, PASSWORD), true);
  assert.deepEqual(await journal(user.id), ["sign_in_failed", "signed_in"]);
  for (let i = 0; i < 5; i++) await signInFrom(source, user.email!, `Mauvais${i}00`);
  const actions = await journal(user.id);
  assert.equal(actions.filter((a) => a === "account_locked").length, 1);
  const rows = await prisma.auditLog.findMany({ where: { entityId: user.id } });
  const written = JSON.stringify(rows.map((row) => row.metadata));
  assert.ok(!written.includes(source) && !written.includes("Mauvais"), "nothing private");
});

test("one connection cannot try passwords on every account", async () => {
  const source = `198.51.100.${randomUUID()}`;
  // One wrong password on each of many accounts: none of them is locked.
  await prisma.auditLog.createMany({
    data: Array.from({ length: 99 }, () => ({
      establishmentId, action: "sign_in_failed", entityType: "user_account",
      metadata: { source: sourceOf(source) },
    })),
  });
  const user = await account("parent");
  assert.equal(await signInFrom(source, user.email!, PASSWORD), true, "still under the limit");
  assert.equal(await signInFrom(source, `nobody-${randomUUID()}@example.test`, "Mauvais000"), false);
  assert.equal(await signInFrom(source, user.email!, PASSWORD), false, "over the limit");
  assert.equal(await signInFrom(`other-${source}`, user.email!, PASSWORD), true, "others are not blocked");
});

test("each answer says what the page may load and use", async () => {
  const { headers } = await get("/fr/login", "");
  const enforced = headers.get("content-security-policy") ?? "";
  assert.match(enforced, /frame-ancestors 'none'/);
  assert.match(enforced, /base-uri 'self'/);
  const watched = headers.get("content-security-policy-report-only") ?? "";
  assert.match(watched, /default-src 'self'/);
  assert.match(watched, /object-src 'none'/);
  assert.match(watched, /report-uri \/api\/csp-report/);
  assert.match(headers.get("permissions-policy") ?? "", /camera=\(self\).*usb=\(\)/);
  assert.match(headers.get("strict-transport-security") ?? "", /max-age=\d{8}/);
});

test("a report on the page's rules is accepted, a big one is not", async () => {
  const send = (body: string) =>
    get("/api/csp-report", "", {
      method: "POST", body, headers: { "Content-Type": "application/csp-report" },
    }).then((answer) => answer.status);
  assert.equal(await send('{"csp-report":{"violated-directive":"img-src"}}'), 204);
  assert.equal(await send("pas du json"), 204);
  assert.equal(await send("x".repeat(20_000)), 413);
});

test("only a super administrator makes an account of the direction", async () => {
  const teacher = await account("enseignant", {
    staffId: (
      await prisma.staff.create({
        data: { establishmentId, firstName: "B", lastName: "PROF", position: "Enseignant" },
      })
    ).id,
  });
  const as = async (role: UserRole) => `${COOKIE}=${await sessionToken(await account(role))}`;
  const [direction, admin] = [await as("direction"), await as("super_admin")];
  const create = async (cookie: string, role: UserRole) => {
    const email = `new-${randomUUID()}@example.test`;
    await act("createUserAccount", "/fr/settings/users", cookie, {
      email, password: "Mangue-verte-48", role, section_scope: "BOTH",
    });
    return prisma.user.count({ where: { email } });
  };
  const promote = async (cookie: string) => {
    await act("changeUserRole", "/fr/settings/users", cookie, teacher.id, {
      role: "direction", section_scope: "BOTH",
    });
    return (await prisma.user.findUniqueOrThrow({ where: { id: teacher.id } })).role;
  };
  assert.equal(await create(direction, "censeur"), 1, "the others, the direction still can");
  assert.equal(await create(direction, "direction"), 0);
  assert.equal(await promote(direction), "enseignant");
  assert.equal(await create(admin, "direction"), 1);
  assert.equal(await promote(admin), "direction");
});

test("the code of a school card tells no more than the photo, the name and the class", async () => {
  const klass = await prisma.class.create({
    data: { establishmentId, sectionId, schoolYearId, name: "5e CARTE", level: "5e", capacity: 60 },
  });
  const pupil = await prisma.student.create({
    data: {
      establishmentId, matricule: `MATR${randomUUID().slice(0, 8)}`,
      firstName: "Aline", lastName: "CARTEPUB", gender: "F",
      dob: new Date("2012-03-17"), pob: "VILLESECRETE",
      fatherName: "PERESECRET", motherName: "MERESECRETE",
      enrollments: { create: { classId: klass.id, schoolYearId } },
    },
  });
  const page = await (await get(`/fr${new URL(cardUrl(pupil.id, schoolYearId)).pathname}`, "")).text();
  for (const shown of ["CARTEPUB", "Aline", "5e CARTE"]) assert.ok(page.includes(shown), shown);
  for (const hidden of [pupil.matricule, "VILLESECRETE", "PERESECRET", "MERESECRETE", "2012"]) {
    assert.ok(!page.includes(hidden), hidden);
  }
});

/** Signs in through the page's own action; the error it answers, or null. */
async function signInPage(email: string, password: string, code?: string) {
  const answer = await act("login", "/fr/login", "", { email, password, code }, "");
  if (answer.headers.getSetCookie().some((c) => c.startsWith(`${COOKIE}=ey`))) return null;
  return /"error":"(\w+)"/.exec(await answer.text())?.[1] ?? "none";
}
/** Turns the second step on, the way the account page does. */
async function withSecondStep(role: UserRole = "direction") {
  const user = await account(role);
  const token = await sessionToken(user);
  const cookie = `${COOKIE}=${token}`;
  assert.doesNotMatch(
    await (await act("startSecondFactor", "/fr/account", cookie, "Mauvais000")).text(), /"key":"[A-Z2-7]{32}"/
  );
  const started = await (await act("startSecondFactor", "/fr/account", cookie, PASSWORD)).text();
  const key = /"key":"([A-Z2-7]{32})"/.exec(started)![1];
  const step = Math.floor(Date.now() / 30_000);
  const wrong = await act("confirmSecondFactor", "/fr/account", cookie, PASSWORD, "000000");
  assert.match(await wrong.text(), /"error":"wrong_code"/);
  const answer = await act("confirmSecondFactor", "/fr/account", cookie, PASSWORD, codeAt(key, step));
  const renewed = answer.headers.getSetCookie()
    .findLast((c) => c.startsWith(`${COOKIE}=ey`))?.split(";")[0];
  const recovery = [...(await answer.text()).matchAll(/"([a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4})"/g)]
    .map((m) => m[1]);
  assert.equal(recovery.length, 10);
  return { user, key, step, cookie, renewed: renewed!, recovery };
}
const opens = async (cookie: string) => (await get("/fr/account", cookie)).status === 200;

test("with a second step, the password alone opens nothing", async () => {
  const { user, key, step, cookie, renewed, recovery } = await withSecondStep();
  assert.equal(await opens(renewed), true, "this session goes on");
  assert.equal(await opens(cookie), false, "the others end");

  const stored = await prisma.secondFactor.findUniqueOrThrow({ where: { userId: user.id } });
  assert.ok(!JSON.stringify(stored).includes(key), "the key is not readable in the database");
  const codes = JSON.stringify(await prisma.recoveryCode.findMany({ where: { userId: user.id } }));
  assert.ok(!recovery.some((code) => codes.includes(code)), "nor the recovery codes");

  assert.equal(await signIn(user.email!, PASSWORD), false, "nor from outside the page");
  assert.equal(await signInPage(user.email!, PASSWORD), "code_needed");
  assert.equal(await signInPage(user.email!, "Mauvais000", codeAt(key, step + 1)), "invalid_credentials");
  assert.equal(await signInPage(user.email!, PASSWORD, "000000"), "wrong_code");
  assert.equal(await signInPage(user.email!, PASSWORD, codeAt(key, step)), "wrong_code", "already used");
  // Two at once with the same code: one gets in.
  const both = await Promise.all([1, 2].map(() => signInPage(user.email!, PASSWORD, codeAt(key, step + 1))));
  assert.deepEqual(both.toSorted(), [null, "wrong_code"].toSorted());
});

test("a recovery code replaces the phone, once", async () => {
  const { user, recovery } = await withSecondStep("super_admin");
  assert.equal(await signInPage(user.email!, PASSWORD, recovery[0].toUpperCase()), null);
  assert.equal(await signInPage(user.email!, PASSWORD, recovery[0]), "wrong_code");
  assert.equal(await signInPage(user.email!, PASSWORD, recovery[1].replaceAll("-", " ")), null);
});

test("codes cannot be guessed one after the other", async () => {
  const { user, recovery } = await withSecondStep();
  // Asking for the code is not a mistake, however often.
  for (let i = 0; i < 7; i++) assert.equal(await signInPage(user.email!, PASSWORD), "code_needed");
  await Promise.all(Array.from({ length: 8 }, (_, i) => signInPage(user.email!, PASSWORD, `00000${i}`)));
  const { lockedUntil } = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  assert.ok(lockedUntil && lockedUntil > new Date(), "locked");
  const minutes = (lockedUntil.getTime() - Date.now()) / 60_000;
  assert.ok(minutes > 13 && minutes <= 15, `for a quarter of an hour, not ${minutes}`);
  assert.notEqual(await signInPage(user.email!, PASSWORD, recovery[0]), null);
});

test("coming back from Google also asks for the code", async () => {
  const { user, recovery } = await withSecondStep();
  const waiting = (id: string, salt = "second-step") =>
    encode({ token: { sub: id }, secret: process.env.AUTH_SECRET!, salt, maxAge: 600 });
  const confirm = async (value: string, code: string) => {
    const answer = await act("confirmGoogle", "/fr/login/verify", `second-step=${value}`, code);
    return answer.headers.getSetCookie().some((c) => c.startsWith(`${COOKIE}=ey`));
  };
  assert.equal(await confirm(await waiting(user.id), "000000"), false);
  assert.equal(await confirm(await waiting(user.id, "other"), recovery[0]), false, "made elsewhere");
  assert.equal(await confirm(await waiting(user.id), recovery[0]), true);
});

test("the second step is removed by its owner, or by a super administrator", async () => {
  const { user, renewed, recovery } = await withSecondStep();
  const has = () => prisma.secondFactor.count({ where: { userId: user.id } });
  await act("removeSecondFactor", "/fr/account", renewed, PASSWORD, "000000");
  await act("removeSecondFactor", "/fr/account", renewed, "Mauvais000", recovery[0]);
  assert.equal(await has(), 1);
  const as = async (role: UserRole) => `${COOKIE}=${await sessionToken(await account(role))}`;
  await act("resetSecondFactor", "/fr/settings/users", await as("direction"), user.id);
  assert.equal(await has(), 1, "not by the direction");
  await act("resetSecondFactor", "/fr/settings/users", await as("super_admin"), user.id);
  assert.equal(await has(), 0);
  assert.equal(await signIn(user.email!, PASSWORD), true);

  const other = await withSecondStep();
  await act("removeSecondFactor", "/fr/account", other.renewed, PASSWORD, other.recovery[0]);
  assert.equal(await prisma.secondFactor.count({ where: { userId: other.user.id } }), 0);
});

test("changing one's password keeps the second step and this session", async () => {
  const { user, renewed } = await withSecondStep();
  const answer = await act("changePassword", "/fr/account", renewed, {
    currentPassword: PASSWORD, newPassword: "Tortue-verte-48", confirmPassword: "Tortue-verte-48",
  });
  const next = answer.headers.getSetCookie().findLast((c) => c.startsWith(`${COOKIE}=ey`))!.split(";")[0];
  assert.equal(await opens(next), true);
  assert.equal(await opens(renewed), false);
  assert.equal(await signInPage(user.email!, "Tortue-verte-48"), "code_needed");
});

test("mistakes made by others on the same connection do not cut these changes short", async () => {
  await prisma.auditLog.createMany({
    data: Array.from({ length: 100 }, () => ({
      establishmentId, action: "sign_in_failed", entityType: "user_account",
      metadata: { source: sourceOf(HERE["x-forwarded-for"]) },
    })),
  });
  // Checks that the recovery codes are shown and that the session goes on.
  const { user, renewed } = await withSecondStep();
  assert.equal(await opens(renewed), true);
  assert.equal(await signInPage(user.email!, PASSWORD), "too_many", "still closed to sign-ins");
});

test("families are not asked for a second step", async () => {
  for (const role of ["eleve", "parent"] as const) {
    const user = await account(role);
    const answer = await act(
      "startSecondFactor", "/fr/account", `${COOKIE}=${await sessionToken(user)}`, PASSWORD
    );
    assert.doesNotMatch(await answer.text(), /"key":"[A-Z2-7]{32}"/);
  }
});
