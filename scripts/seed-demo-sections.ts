// Fills the sections that seed-demo-data.ts leaves empty: staff, assignments,
// timetables, accounts for every role, announcements, sanctions, grades of the
// remaining sequences, report card remarks, council decisions, conduct, messages, Mobile Money transactions and the audit log.
// Local databases only. Each block is skipped when its data already exists, and
// everything is written in one transaction. Nothing is sent to anyone.
//
// Usage (after seed:demo):
//   npx tsx --env-file=.env.local scripts/seed-demo-sections.ts

import { randomUUID } from "crypto";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type UserRole } from "../lib/generated/prisma/client";

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];
const host = new URL(process.env.DATABASE_URL ?? "postgresql://missing").hostname;
if (!LOCAL_HOSTS.includes(host)) {
  console.error(`Refusing to write demo data to a non-local database (${host}).`);
  process.exit(1);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const DEMO_PASSWORD = "Demo2026";
const DEMO_DOMAIN = "edubiobala.test";

// Fixed seed, so that a fresh database always gets comparable data.
let state = 20261224;
function rand(): number {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T,>(items: readonly T[]): T => items[Math.floor(rand() * items.length)];

const DAY_MS = 86_400_000;
const daysAgo = (n: number, hour = 9) => {
  const d = new Date(Date.now() - n * DAY_MS);
  d.setHours(hour, Math.floor(rand() * 60), 0, 0);
  return d < new Date() ? d : new Date();
};

const FIRST_NAMES = {
  FR: ["Jean-Marie", "Clarisse", "Olivier", "Bertrand", "Nadège", "Thierry", "Yolande", "Achille", "Mireille", "Guy", "Estelle", "Rodrigue", "Carine", "Blaise", "Hortense"],
  EN: ["Divine", "Evelyn", "Nelson", "Beatrice", "Elvis", "Grace", "Julius", "Prudence", "Walter", "Delphine", "Kingsley", "Irene"],
};
const LAST_NAMES = {
  FR: ["Ngando", "Ekambi", "Tchoumi", "Mbappe", "Nkongo", "Epée", "Fotso", "Ebongue", "Moukoko", "Siewe", "Essomba", "Njoya", "Ewane", "Kamdem", "Ngollé"],
  EN: ["Tabe", "Fon", "Ngwa", "Achu", "Mbah", "Enow", "Che", "Ndifor", "Ashu", "Nkeng", "Tanyi", "Awah"],
};
const DISTRICTS = ["Quartier 1", "Quartier 2", "Quartier 3", "Ekangté", "Baré", "Mbaressoumtou", "Ehalmoa"];

// Seven 55-minute periods a day, Monday to Friday.
const PERIODS = [
  ["07:30", "08:25"], ["08:25", "09:20"], ["09:20", "10:15"], ["10:30", "11:25"],
  ["11:25", "12:20"], ["12:50", "13:45"], ["13:45", "14:40"],
];
const SLOTS = 5 * PERIODS.length;
const MAX_LOAD = 20;

type Need = { classId: string; subjectId: string; staffId: string; periods: number };
type Placed = { classId: string; subjectId: string; staffId: string; slot: number };

/** Places every period so that no class or teacher is booked twice. */
function buildTimetable(needs: Need[]): Placed[] {
  let best: { placed: Placed[]; missing: number } | null = null;
  for (let attempt = 0; attempt < 300; attempt++) {
    const busy = new Set<string>();
    const load = new Map<string, number>();
    for (const n of needs) {
      load.set(n.staffId, (load.get(n.staffId) ?? 0) + n.periods);
      load.set(n.classId, (load.get(n.classId) ?? 0) + n.periods);
    }
    const lessons = needs
      .flatMap((n) => Array.from({ length: n.periods }, () => n))
      .map((n) => ({ n, k: load.get(n.staffId)! + load.get(n.classId)! + rand() * 6 }))
      .sort((a, b) => b.k - a.k);
    const perDay = new Map<string, number>();
    const placed: Placed[] = [];
    let missing = 0;
    for (const { n } of lessons) {
      let choice = -1;
      let cost = Infinity;
      for (let slot = 0; slot < SLOTS; slot++) {
        if (busy.has(`${n.classId}|${slot}`) || busy.has(`${n.staffId}|${slot}`)) continue;
        const day = Math.floor(slot / PERIODS.length);
        const repeats = perDay.get(`${n.classId}|${n.subjectId}|${day}`) ?? 0;
        const c = repeats * 10 + (slot % PERIODS.length) * 0.4 + rand();
        if (c < cost) [cost, choice] = [c, slot];
      }
      if (choice === -1) {
        missing++;
        continue;
      }
      busy.add(`${n.classId}|${choice}`).add(`${n.staffId}|${choice}`);
      const key = `${n.classId}|${n.subjectId}|${Math.floor(choice / PERIODS.length)}`;
      perDay.set(key, (perDay.get(key) ?? 0) + 1);
      placed.push({ classId: n.classId, subjectId: n.subjectId, staffId: n.staffId, slot: choice });
    }
    if (!best || missing < best.missing) best = { placed, missing };
    if (missing === 0) break;
  }
  if (best!.missing > 0) console.warn(`Timetable: ${best!.missing} periods could not be placed.`);
  return best!.placed;
}

const REMARKS = {
  FR: [
    [16, "Excellent trimestre. Travail remarquable et régulier, continuez ainsi.", { congratulations: true }],
    [14, "Très bon trimestre. Élève sérieux et appliqué.", { honourRoll: true }],
    [12, "Bon travail dans l'ensemble. Peut viser plus haut.", { encouragements: true }],
    [10, "Résultats passables. Plus de régularité est attendue.", {}],
    [8, "Trimestre insuffisant. Des efforts sont nécessaires dans les matières principales.", {}],
    [0, "Résultats très faibles. Un suivi rapproché avec la famille est indispensable.", { workBlame: true }],
  ],
  EN: [
    [16, "Excellent term. Outstanding and consistent work, keep it up.", { congratulations: true }],
    [14, "Very good term. Serious and hard-working student.", { honourRoll: true }],
    [12, "Good work overall. Can aim higher.", { encouragements: true }],
    [10, "Fair results. More consistency is expected.", {}],
    [8, "Below average. More effort is needed in the main subjects.", {}],
    [0, "Very weak results. Close follow-up with the family is needed.", { workBlame: true }],
  ],
} as const;

const SANCTIONS = {
  FR: [
    ["Avertissement", "Absences répétées non justifiées"],
    ["Avertissement", "Retards répétés en première heure"],
    ["Retenue", "Devoirs non rendus à plusieurs reprises"],
    ["Blâme", "Bavardages et insolence envers un enseignant"],
    ["Exclusion temporaire (3 jours)", "Bagarre dans la cour de l'établissement"],
  ],
  EN: [
    ["Warning", "Repeated unjustified absences"],
    ["Warning", "Repeatedly late for the first period"],
    ["Detention", "Homework not handed in several times"],
    ["Reprimand", "Disrespect towards a teacher"],
    ["Suspension (3 days)", "Fighting on the school grounds"],
  ],
} as const;

async function main() {
  const year = await prisma.schoolYear.findFirst({ where: { isCurrent: true } });
  if (!year) throw new Error("No current school year. Run the base seed first.");
  const { establishmentId } = year;

  const classes = await prisma.class.findMany({
    where: { schoolYearId: year.id },
    include: { section: true, classSubjects: { include: { subject: true } } },
    orderBy: { name: "asc" },
  });
  if (!classes.some((c) => c.classSubjects.length > 0)) {
    throw new Error("Classes have no subjects. Run seed:demo first.");
  }
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

  await prisma.$transaction(
    async (tx) => {
      const audit: { action: string; entityType: string; entityId: string; createdAt: Date }[] = [];

      // Staff, assignments and authors of the existing records
      if ((await tx.staff.count({ where: { establishmentId } })) === 0) {
        const staff: { id: string; establishmentId: string; firstName: string; lastName: string; phone: string; email: string; position: string }[] = [];
        const used = new Set<string>();
        const hire = (code: "FR" | "EN", position: string) => {
          let firstName: string, lastName: string;
          do {
            firstName = pick(FIRST_NAMES[code]);
            lastName = pick(LAST_NAMES[code]);
          } while (used.has(`${firstName} ${lastName}`));
          used.add(`${firstName} ${lastName}`);
          const n = String(staff.length + 1).padStart(3, "0");
          const member = {
            id: randomUUID(), establishmentId, firstName, lastName, position,
            // Placeholder numbers and a reserved domain: never reach anyone.
            phone: `+237 600 01 0${n[0]} ${n.slice(1)}`,
            email: `personnel${n}@example.test`,
          };
          staff.push(member);
          audit.push({ action: "create", entityType: "staff", entityId: member.id, createdAt: daysAgo(100 - (staff.length % 20)) });
          return member.id;
        };
        hire("FR", "Proviseur");
        hire("FR", "Censeur (section francophone)");
        hire("EN", "Vice-Principal (section anglophone)");
        const monitors = { FR: hire("FR", "Surveillant général"), EN: hire("EN", "Discipline Master") };
        const bursar = hire("FR", "Intendant");
        hire("FR", "Secrétaire");
        hire("EN", "Secrétaire");
        hire("FR", "Conseiller d'orientation");

        const assignments: { staffId: string; subjectId: string; classId: string }[] = [];
        const bySubject = new Map<string, { code: "FR" | "EN"; name: string; subjectId: string; items: { classId: string; periods: number }[] }>();
        for (const c of classes) {
          for (const cs of c.classSubjects) {
            const code = c.section.code;
            const entry = bySubject.get(cs.subjectId) ?? {
              code, subjectId: cs.subjectId, items: [],
              name: code === "FR" ? cs.subject.nameFr : cs.subject.nameEn,
            };
            entry.items.push({ classId: c.id, periods: Math.min(4, Math.max(1, Math.round(Number(cs.coefficient)))) });
            bySubject.set(cs.subjectId, entry);
          }
        }
        for (const s of bySubject.values()) {
          const total = s.items.reduce((n, i) => n + i.periods, 0);
          const team = Array.from({ length: Math.ceil(total / (MAX_LOAD - 3)) }, () => ({
            id: hire(s.code, `${s.code === "FR" ? "Enseignant" : "Teacher"} (${s.name})`), load: 0,
          }));
          for (const item of [...s.items].sort((a, b) => b.periods - a.periods)) {
            const teacher = team.reduce((a, b) => (b.load < a.load ? b : a));
            teacher.load += item.periods;
            assignments.push({ staffId: teacher.id, subjectId: s.subjectId, classId: item.classId });
          }
        }
        await tx.staff.createMany({ data: staff });
        await tx.staffAssignment.createMany({ data: assignments });
        console.log(`Staff: ${staff.length} created, ${assignments.length} assignments.`);

        for (const a of assignments) {
          await tx.grade.updateMany({
            where: { classId: a.classId, subjectId: a.subjectId, enteredById: null },
            data: { enteredById: a.staffId },
          });
        }
        for (const code of ["FR", "EN"] as const) {
          await tx.absence.updateMany({
            where: { recordedById: null, class: { schoolYearId: year.id, section: { code } } },
            data: { recordedById: monitors[code] },
          });
        }
        await tx.payment.updateMany({
          where: { schoolYearId: year.id, recordedById: null },
          data: { recordedById: bursar },
        });
      } else console.log("Staff: already present, skipped.");

      const byPosition = async (start: string) =>
        tx.staff.findFirst({ where: { establishmentId, position: { startsWith: start } }, orderBy: { email: "asc" } });
      const principal = await byPosition("Proviseur");
      const censor = await byPosition("Censeur");
      const secretary = await byPosition("Secrétaire");
      const monitorFr = await byPosition("Surveillant");
      const monitorEn = await byPosition("Discipline");

      // Timetables: each class keeps its own room
      if ((await tx.lesson.count({ where: { establishmentId } })) === 0) {
        const assignments = await tx.staffAssignment.findMany({ where: { class: { schoolYearId: year.id } } });
        const teacherOf = new Map(assignments.map((a) => [`${a.classId}|${a.subjectId}`, a.staffId]));
        const needs = classes.flatMap((c) =>
          c.classSubjects.flatMap((cs) => {
            const staffId = teacherOf.get(`${c.id}|${cs.subjectId}`);
            return staffId
              ? [{ classId: c.id, subjectId: cs.subjectId, staffId, periods: Math.min(4, Math.max(1, Math.round(Number(cs.coefficient)))) }]
              : [];
          })
        );
        const rooms = new Map(classes.map((c, i) => [c.id, `Salle ${String(i + 1).padStart(2, "0")}`]));
        const lessons = buildTimetable(needs).map((p) => {
          const [startTime, endTime] = PERIODS[p.slot % PERIODS.length];
          return {
            establishmentId, classId: p.classId, subjectId: p.subjectId, staffId: p.staffId,
            dayOfWeek: Math.floor(p.slot / PERIODS.length) + 1, startTime, endTime, room: rooms.get(p.classId)!,
          };
        });
        await tx.lesson.createMany({ data: lessons });
        console.log(`Timetables: ${lessons.length} lessons created.`);
      } else console.log("Timetables: already present, skipped.");

      // Accounts: one per role. The parent has several children, one of whom
      // is the pupil account.
      const accounts = new Map<string, string>();
      const teacherLink = await tx.staffAssignment.findFirst({
        where: { class: { name: "3ème", schoolYearId: year.id }, subject: { nameFr: "Mathématiques" } },
      });
      const families = await tx.guardian.findMany({
        where: { establishmentId, OR: [{ userLink: null }, { userLink: { email: `parent@${DEMO_DOMAIN}` } }], students: { some: { student: { enrollments: { some: { class: { name: "3ème" } } } } } } },
        include: { students: { include: { student: { include: { enrollments: { include: { class: true } } } } } } },
        orderBy: { email: "asc" },
      });
      const linked = await tx.user.findUnique({ where: { email: `parent@${DEMO_DOMAIN}` } });
      const family =
        families.find((f) => f.id === linked?.guardianId) ??
        [...families].sort((a, b) => b.students.length - a.students.length)[0];
      const pupil = family?.students.find((s) => s.student.enrollments.some((e) => e.class.name === "3ème"))?.student;
      const wanted: { name: string; role: UserRole; staffId?: string; studentId?: string; guardianId?: string }[] = [
        { name: "direction", role: "direction", staffId: principal?.id },
        { name: "censeur", role: "censeur", staffId: censor?.id },
        { name: "secretariat", role: "secretariat", staffId: secretary?.id },
        { name: "enseignant", role: "enseignant", staffId: teacherLink?.staffId },
        { name: "eleve", role: "eleve", studentId: pupil?.id },
        { name: "parent", role: "parent", guardianId: family?.id },
      ];
      for (const { name, role, ...link } of wanted) {
        const email = `${name}@${DEMO_DOMAIN}`;
        const existing = await tx.user.findUnique({ where: { email } });
        if (existing) {
          accounts.set(name, existing.id);
          continue;
        }
        if (!Object.values(link)[0]) {
          console.warn(`Account ${email}: no matching record, skipped.`);
          continue;
        }
        const user = await tx.user.create({ data: { establishmentId, email, passwordHash, role, ...link } });
        accounts.set(name, user.id);
        audit.push({ action: "create", entityType: "user_account", entityId: user.id, createdAt: daysAgo(80) });
        console.log(`Account created: ${email} (${role})`);
      }
      const demoStudents = await tx.studentGuardian.findMany({
        where: { guardian: { userLink: { email: `parent@${DEMO_DOMAIN}` } } },
        include: { student: { include: { enrollments: { include: { class: { include: { section: true } } } } } } },
      });

      // The demo pupil needs absences, or the portal attendance page is empty
      const pupilClass = pupil?.enrollments.find((e) => e.class.name === "3ème")?.classId;
      if (pupil && pupilClass && (await tx.absence.count({ where: { studentId: pupil.id } })) === 0) {
        const startYear = year.startDate.getUTCFullYear();
        const dates = [[10, 6], [11, 12], [12, 3]].map(([m, d]) => new Date(Date.UTC(startYear, m - 1, d)));
        await tx.absence.createMany({
          data: dates.filter((d) => d < new Date()).map((date, i) => ({
            studentId: pupil.id, classId: pupilClass, date, justified: i === 0,
            justification: i === 0 ? "Maladie (certificat médical)" : null, recordedById: monitorFr?.id,
          })),
        });
        console.log("Demo pupil absences: created.");
      }

      // Main teachers: the one with the most important subject of the class. The
      // teacher account always gets one, so that it can print report cards.
      const noMainTeacher = await tx.class.findMany({
        where: { schoolYearId: year.id, mainTeacherId: null },
        include: { classSubjects: { orderBy: [{ coefficient: "desc" }, { subjectId: "asc" }] }, staffAssignments: true },
        orderBy: { name: "asc" },
      });
      const chosen = new Set<string>();
      if (teacherLink && noMainTeacher.some((c) => c.id === teacherLink.classId)) {
        await tx.class.update({ where: { id: teacherLink.classId }, data: { mainTeacherId: teacherLink.staffId } });
        chosen.add(teacherLink.staffId);
      }
      for (const c of noMainTeacher) {
        if (c.id === teacherLink?.classId) continue;
        const candidates = c.classSubjects.flatMap((cs) =>
          c.staffAssignments.filter((a) => a.subjectId === cs.subjectId).map((a) => a.staffId)
        );
        const mainTeacherId = candidates.find((id) => !chosen.has(id)) ?? candidates[0];
        if (!mainTeacherId) continue;
        chosen.add(mainTeacherId);
        await tx.class.update({ where: { id: c.id }, data: { mainTeacherId } });
      }
      console.log(`Main teachers: ${chosen.size} set.`);

      // Contact details left empty by the base seeds
      const noAddress = await tx.student.findMany({ where: { establishmentId, address: null }, select: { id: true } });
      const districts = new Map<string, string[]>();
      for (const s of noAddress) {
        const d = pick(DISTRICTS);
        districts.set(d, [...(districts.get(d) ?? []), s.id]);
      }
      for (const [district, ids] of districts) {
        await tx.student.updateMany({ where: { id: { in: ids } }, data: { address: `${district}, Nkongsamba` } });
      }
      await tx.establishment.updateMany({ where: { id: establishmentId, phone: null }, data: { phone: "+237 600 00 00 00" } });
      await tx.establishment.updateMany({ where: { id: establishmentId, email: null }, data: { email: "contact@example.test" } });

      // Announcements: one for each kind of audience
      if ((await tx.announcement.count({ where: { establishmentId } })) === 0) {
        const sectionId = (code: string) => classes.find((c) => c.section.code === code)?.sectionId;
        const classId = (name: string) => classes.find((c) => c.name === name)?.id;
        const items: { title: string; body: string; days: number; authorId?: string; sectionId?: string; classId?: string; role?: UserRole }[] = [
          { title: "Rentrée scolaire 2026-2027", body: "Bienvenue à toutes et à tous. Les cours commencent à 7h30 précises. Le port de la tenue réglementaire est obligatoire.", days: 108, authorId: principal?.id },
          { title: "Réunion des enseignants", body: "Réunion pédagogique en salle des professeurs : bilan des séquences et préparation des conseils de classe.", days: 24, authorId: censor?.id, role: "enseignant" },
          { title: "Deuxième tranche des frais de scolarité", body: "Les parents sont priés de régler la deuxième tranche auprès de l'intendance. Un reçu est remis pour chaque versement.", days: 20, authorId: secretary?.id, role: "parent" },
          { title: "End of term examinations", body: "The end of term timetable is posted on the notice board. Please bring your school ID card to every paper.", days: 17, authorId: censor?.id, sectionId: sectionId("EN") },
          { title: "BEPC blanc de la classe de 3ème", body: "Le premier BEPC blanc aura lieu à la rentrée de janvier. Le programme de révision est disponible auprès des enseignants.", days: 9, authorId: teacherLink?.staffId, classId: classId("3ème") },
          { title: "Remise des bulletins du premier trimestre", body: "Les bulletins du premier trimestre sont disponibles. Les parents peuvent rencontrer les enseignants sur rendez-vous.", days: 5, authorId: principal?.id },
          { title: "Congés de fin d'année", body: "L'administration souhaite de bonnes fêtes à toute la communauté éducative. Consultez le calendrier affiché pour la date de reprise.", days: 3, authorId: principal?.id },
        ];
        for (const { days, ...data } of items) {
          const a = await tx.announcement.create({ data: { establishmentId, createdAt: daysAgo(days), ...data } });
          audit.push({ action: "create", entityType: "announcement", entityId: a.id, createdAt: a.createdAt });
        }
        console.log(`Announcements: ${items.length} created.`);
      } else console.log("Announcements: already present, skipped.");

      // Sanctions: students with the most unjustified absences, and one for
      // the demo family so that the portals show it too
      if ((await tx.sanction.count()) === 0) {
        const worst = await tx.absence.groupBy({
          by: ["studentId", "classId"],
          where: { justified: false, class: { schoolYearId: year.id } },
          _count: true, orderBy: [{ _count: { studentId: "desc" } }, { studentId: "asc" }], take: 60,
        });
        const codeOf = new Map(classes.map((c) => [c.id, c.section.code]));
        const targets = worst.map((w) => ({ studentId: w.studentId, code: codeOf.get(w.classId)! }));
        if (pupil && !targets.some((t) => t.studentId === pupil.id)) targets.push({ studentId: pupil.id, code: "FR" });
        for (const [i, { studentId, code }] of targets.entries()) {
          const [type, reason] = SANCTIONS[code][i < 25 ? 0 : 1 + Math.floor(rand() * 4)];
          const at = daysAgo(8 + Math.floor(rand() * 80));
          const s = await tx.sanction.create({
            data: { studentId, type, reason, date: at, createdAt: at, decidedById: (code === "FR" ? monitorFr : monitorEn)?.id },
          });
          audit.push({ action: "create", entityType: "sanction", entityId: s.id, createdAt: at });
        }
        console.log(`Sanctions: ${targets.length} created.`);
      } else console.log("Sanctions: already present, skipped.");

      // Grades of the sequences that have none yet, so that every term and the
      // yearly results can be tested. They stay close to the pupil's own level.
      const emptySequences = await tx.sequence.findMany({
        where: { term: { schoolYearId: year.id }, grades: { none: {} } },
        include: { term: true }, orderBy: [{ term: { order: "asc" } }, { order: "asc" }],
      });
      if (emptySequences.length > 0) {
        const levels = await tx.grade.groupBy({
          by: ["studentId", "subjectId", "classId"], where: { class: { schoolYearId: year.id } },
          _avg: { score: true }, orderBy: [{ studentId: "asc" }, { subjectId: "asc" }],
        });
        const teachers = new Map(
          (await tx.staffAssignment.findMany({ where: { class: { schoolYearId: year.id } } }))
            .map((a) => [`${a.classId}|${a.subjectId}`, a.staffId])
        );
        const sectionOf = new Map(classes.map((c) => [c.id, c.sectionId]));
        const trends = new Map<string, number>();
        const rows: { studentId: string; subjectId: string; classId: string; sequenceId: string; score: number; enteredById: string | null }[] = [];
        for (const l of levels) {
          // Each pupil slowly improves or declines over the year.
          if (!trends.has(l.studentId)) trends.set(l.studentId, (rand() - 0.45) * 1.2);
          for (const q of emptySequences) {
            if (q.term.sectionId !== sectionOf.get(l.classId) || rand() < 0.02) continue; // missed the assessment
            const raw = Number(l._avg.score) + trends.get(l.studentId)! * (q.term.order - 1) + (rand() + rand() - 1) * 2.5;
            rows.push({
              studentId: l.studentId, subjectId: l.subjectId, classId: l.classId, sequenceId: q.id,
              score: Math.round(Math.min(19.5, Math.max(0.5, raw)) * 4) / 4,
              enteredById: teachers.get(`${l.classId}|${l.subjectId}`) ?? null,
            });
          }
        }
        for (let i = 0; i < rows.length; i += 2000) await tx.grade.createMany({ data: rows.slice(i, i + 2000) });
        console.log(`Grades: ${rows.length} created for ${emptySequences.length} sequences.`);
      } else console.log("Grades: every sequence already has some, skipped.");

      // The first term is complete: every pupil has every grade
      const missing = await tx.$queryRaw<{ studentId: string; subjectId: string; classId: string; sequenceId: string; level: number }[]>`
        SELECT e."studentId", cs."subjectId", e."classId", q.id AS "sequenceId",
               COALESCE(
                 (SELECT AVG(g.score) FROM "Grade" g WHERE g."studentId" = e."studentId" AND g."subjectId" = cs."subjectId"),
                 (SELECT AVG(g.score) FROM "Grade" g WHERE g."studentId" = e."studentId"), 10)::float8 AS level
        FROM "Enrollment" e
        JOIN "Class" c ON c.id = e."classId"
        JOIN "ClassSubject" cs ON cs."classId" = c.id
        JOIN "Term" t ON t."schoolYearId" = c."schoolYearId" AND t."sectionId" = c."sectionId" AND t."order" = 1
        JOIN "Sequence" q ON q."termId" = t.id
        WHERE c."schoolYearId" = ${year.id} AND e.status = 'active'
          AND NOT EXISTS (SELECT 1 FROM "Grade" g WHERE g."studentId" = e."studentId" AND g."subjectId" = cs."subjectId" AND g."sequenceId" = q.id)
        ORDER BY 1, 2, 4`;
      if (missing.length > 0) {
        const teachers = new Map(
          (await tx.staffAssignment.findMany({ where: { class: { schoolYearId: year.id } } }))
            .map((a) => [`${a.classId}|${a.subjectId}`, a.staffId])
        );
        await tx.grade.createMany({
          data: missing.map(({ level, ...m }) => ({
            ...m, enteredById: teachers.get(`${m.classId}|${m.subjectId}`) ?? null,
            score: Math.round(Math.min(19.5, Math.max(0.5, level + (rand() - 0.5) * 2)) * 4) / 4,
          })),
        });
      }
      console.log(`First term: ${missing.length} missing grades filled.`);

      // Report card remarks, for the terms that have grades but no remark
      const remarkedTerms = new Set(
        (await tx.reportCardRemark.findMany({ where: { term: { schoolYearId: year.id } }, distinct: ["termId"], select: { termId: true } }))
          .map((r) => r.termId)
      );
      if ((await tx.term.count({ where: { schoolYearId: year.id, id: { notIn: [...remarkedTerms] }, sequences: { some: { grades: { some: {} } } } } })) > 0) {
        const averages = await tx.$queryRaw<{ studentId: string; termId: string; code: "FR" | "EN"; average: number }[]>`
          SELECT x."studentId", x."termId", x.code,
                 (SUM(x.score * x.coefficient) / SUM(x.coefficient))::float8 AS average
          FROM (
            SELECT g."studentId", q."termId", s.code::text AS code, g."subjectId",
                   AVG(g.score) AS score, MAX(cs.coefficient) AS coefficient
            FROM "Grade" g
            JOIN "Sequence" q ON q.id = g."sequenceId"
            JOIN "Class" c ON c.id = g."classId"
            JOIN "Section" s ON s.id = c."sectionId"
            JOIN "ClassSubject" cs ON cs."classId" = g."classId" AND cs."subjectId" = g."subjectId"
            WHERE c."schoolYearId" = ${year.id}
            GROUP BY 1, 2, 3, 4
          ) x GROUP BY 1, 2, 3`;
        const data = averages.filter((a) => !remarkedTerms.has(a.termId)).map((a) => {
          const [, remark, council] = REMARKS[a.code].find(([min]) => a.average >= min)!;
          return { studentId: a.studentId, termId: a.termId, remark, authorId: censor?.id,
            workBlame: false, conductWarning: false, conductBlame: false,
            honourRoll: false, encouragements: false, congratulations: false,
            ...council,
          };
        });
        await tx.reportCardRemark.createMany({ data });
        console.log(`Report card remarks: ${data.length} created.`);
      } else console.log("Report card remarks: already present, skipped.");

      // Council decisions left empty on existing remarks. The free-text decision
      // of earlier versions of this script is replaced by the official boxes.
      const undecided = await tx.reportCardRemark.findMany({
        where: {
          term: { schoolYearId: year.id }, workBlame: null, conductWarning: null, conductBlame: null,
          honourRoll: null, encouragements: null, congratulations: null,
        },
        select: { id: true, remark: true },
      });
      for (const [, remark, council] of [...REMARKS.FR, ...REMARKS.EN]) {
        const ids = undecided.filter((u) => u.remark === remark).map((u) => u.id);
        await tx.reportCardRemark.updateMany({
          where: { id: { in: ids } },
          data: {
            workBlame: false, conductWarning: false, conductBlame: false,
            honourRoll: false, encouragements: false, congratulations: false,
            ...council, decision: null,
          },
        });
      }
      console.log(`Council decisions: ${undecided.length} remarks completed.`);

      // First-term conduct, from the attendance register (7 hours a day) and the
      // sanctions of the term
      const termEnd = new Date(Date.UTC(year.startDate.getUTCFullYear(), 11, 31));
      const conduct = await tx.$executeRaw`
        UPDATE "ReportCardRemark" r SET
          "absenceHours" = 7 * (SELECT COUNT(*) FROM "Absence" a WHERE a."studentId" = r."studentId" AND a.date BETWEEN ${year.startDate} AND ${termEnd}),
          "unjustifiedHours" = 7 * (SELECT COUNT(*) FROM "Absence" a WHERE a."studentId" = r."studentId" AND NOT a.justified AND a.date BETWEEN ${year.startDate} AND ${termEnd}),
          "detentionHours" = 2 * (SELECT COUNT(*) FROM "Sanction" s WHERE s."studentId" = r."studentId" AND s.type ~* 'retenue|detention' AND s.date BETWEEN ${year.startDate} AND ${termEnd}),
          "exclusionDays" = 3 * (SELECT COUNT(*) FROM "Sanction" s WHERE s."studentId" = r."studentId" AND s.type ~* 'exclu|suspen' AND s.date BETWEEN ${year.startDate} AND ${termEnd}),
          "conductWarning" = EXISTS (SELECT 1 FROM "Sanction" s WHERE s."studentId" = r."studentId" AND s.type ~* 'avertissement|warning' AND s.date BETWEEN ${year.startDate} AND ${termEnd}),
          "conductBlame" = EXISTS (SELECT 1 FROM "Sanction" s WHERE s."studentId" = r."studentId" AND s.type ~* 'blâme|reprimand' AND s.date BETWEEN ${year.startDate} AND ${termEnd})
        FROM "Term" t
        WHERE t.id = r."termId" AND t."schoolYearId" = ${year.id} AND t."order" = 1 AND r."absenceHours" IS NULL`;
      console.log(`First-term conduct: ${conduct} report cards completed.`);

      // Mobile Money: confirmed ones match existing payments
      if ((await tx.mobileMoneyTransaction.count({ where: { establishmentId } })) === 0) {
        const payments = await tx.payment.findMany({
          where: { schoolYearId: year.id, method: "mobile_money" }, orderBy: { receiptNumber: "asc" }, take: 40,
        });
        const phone = () => `6000000${String(Math.floor(rand() * 100)).padStart(2, "0")}`;
        const base = { establishmentId, schoolYearId: year.id, provider: "mobile_money" };
        const rows = payments.map((p) => ({
          ...base, studentId: p.studentId, amount: p.amount, phone: phone(), externalRef: `DEMO-${randomUUID()}`,
          providerRef: p.reference, status: "success" as const, paymentId: p.id, createdAt: p.paidAt, confirmedAt: p.paidAt,
        }));
        const open = [...demoStudents.map((d) => d.studentId), ...payments.slice(0, 8).map((p) => p.studentId)].flatMap((studentId) =>
          (["failed", "pending"] as const).map((status) => ({
            ...base, studentId, amount: 15_000, phone: phone(), externalRef: `DEMO-${randomUUID()}`, status,
            createdAt: daysAgo(status === "failed" ? 4 : 1),
          }))
        );
        await tx.mobileMoneyTransaction.createMany({ data: rows });
        await tx.mobileMoneyTransaction.createMany({ data: open });
        console.log(`Mobile Money: ${rows.length + open.length} transactions created.`);
      } else console.log("Mobile Money: already present, skipped.");

      // Messages. Existing super admins are included, so the inbox is filled
      // whichever account is used. The last message of some threads is unread.
      if ((await tx.thread.count({ where: { establishmentId } })) === 0) {
        const admins = (await tx.user.findMany({ where: { establishmentId, role: "super_admin" } })).map((u) => u.id);
        const threads: { subject: string; days: number; extra?: string[]; unread?: boolean; messages: [string, string][] }[] = [
          { subject: "Absence de mon enfant lundi", days: 12, messages: [
            ["parent", "Bonjour, mon enfant était souffrant lundi. Je vous transmets le certificat médical."],
            ["secretariat", "Bonjour, merci. L'absence sera justifiée dès réception du certificat."],
            ["parent", "Merci beaucoup, je le dépose demain matin."]] },
          { subject: "Rendez-vous avec le professeur de mathématiques", days: 6, unread: true, messages: [
            ["parent", "Bonjour, serait-il possible de vous rencontrer au sujet des notes de ce trimestre ?"],
            ["enseignant", "Bonjour, avec plaisir. Je suis disponible le jeudi après 14h40."]] },
          { subject: "Question sur le devoir de mathématiques", days: 15, messages: [
            ["eleve", "Bonjour, l'exercice 4 est-il à faire en entier ?"],
            ["enseignant", "Bonjour, seulement les questions 1 à 3. Bon courage."]] },
          { subject: "Préparation des conseils de classe", days: 10, extra: admins, unread: true, messages: [
            ["direction", "Merci de vérifier que toutes les notes du premier trimestre sont saisies."],
            ["enseignant", "Les notes de mathématiques de mes classes sont complètes."],
            ["censeur", "Il reste quelques élèves absents aux évaluations. Je fais le point avec les enseignants."]] },
          { subject: "Relance des frais de scolarité", days: 4, extra: admins, unread: true, messages: [
            ["secretariat", "La liste des élèves en retard de paiement est à jour dans la rubrique Frais."],
            ["direction", "Bien reçu. Préparez les relances pour la rentrée de janvier."]] },
        ];
        let count = 0;
        for (const th of threads) {
          const authors = [...new Set(th.messages.map(([who]) => who))];
          if (authors.some((who) => !accounts.has(who))) continue;
          const start = daysAgo(th.days, 8).getTime();
          const times = th.messages.map((_, i) => new Date(start + i * 3 * 3_600_000));
          const last = times[times.length - 1];
          const lastAuthor = accounts.get(th.messages[th.messages.length - 1][0])!;
          const participants = [...new Set([...authors.map((who) => accounts.get(who)!), ...(th.extra ?? [])])];
          await tx.thread.create({
            data: {
              establishmentId, subject: th.subject, createdById: accounts.get(th.messages[0][0])!, createdAt: times[0], lastMessageAt: last,
              participants: { create: participants.map((userId) => ({ userId, lastReadAt: th.unread && userId !== lastAuthor ? times[0] : last })) },
              messages: { create: th.messages.map(([who, body], i) => ({ authorId: accounts.get(who)!, body, createdAt: times[i] })) },
            },
          });
          count++;
        }
        console.log(`Messages: ${count} threads created.`);
      } else console.log("Messages: already present, skipped.");

      // Audit log entries for what was created above
      if (audit.length > 0) {
        await tx.auditLog.createMany({
          data: audit.map((a) => ({
            ...a, establishmentId, metadata: { demo: true },
            actorUserId: accounts.get(a.entityType === "sanction" ? "censeur" : "direction") ?? null,
          })),
        });
        console.log(`Audit log: ${audit.length} entries created.`);
      }
    },
    { maxWait: 10_000, timeout: 180_000 }
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
