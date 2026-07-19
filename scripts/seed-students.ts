// Fills every class of the current school year up to 60 enrolled students,
// with unique matricules, section-appropriate Cameroonian names, and
// age-appropriate dates of birth. Idempotent: classes already at/above the
// target are skipped, and matricule numbering continues from the highest
// existing sequence per section.
//
// Usage:
//   npx tsx --env-file=.env.local scripts/seed-students.ts

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const TARGET_PER_CLASS = 60;

// Name pools are split by section so Francophone classes draw from
// Centre/Littoral/South-style names and Anglophone classes from
// Northwest/Southwest-style names.
const FR_MALE_FIRST = [
  "Jean", "Pierre", "Paul", "Emmanuel", "Joseph", "François", "Bernard",
  "Vincent", "Alain", "Patrice", "Serge", "Yannick", "Franck", "Cédric",
  "Arnaud", "Hervé", "Blaise", "Rodrigue", "Landry", "Ghislain", "Christian",
  "Aristide", "Boris", "Kevin", "Junior", "Steve", "Merlin", "Ivan", "Axel",
];
const FR_FEMALE_FIRST = [
  "Marie", "Chantal", "Solange", "Brigitte", "Carine", "Sandrine", "Nadège",
  "Estelle", "Aurélie", "Vanessa", "Michelle", "Florence", "Clarisse",
  "Pascaline", "Larissa", "Gaëlle", "Rosine", "Judith", "Prisca", "Reine",
  "Élodie", "Sylvie", "Audrey", "Cynthia", "Grace", "Diane", "Line",
];
const FR_LAST = [
  "Mbarga", "Owona", "Essomba", "Ateba", "Onana", "Abega", "Nkodo",
  "Etoundi", "Ngo Bell", "Fouda", "Zang", "Mvondo", "Nga", "Ekani", "Bikoi",
  "Njoya", "Kamdem", "Fotso", "Tchoumi", "Djoumessi", "Kenmogne", "Wandji",
  "Nono", "Sagne", "Talla", "Fokou", "Mballa", "Ondoa", "Assembe", "Bella",
];
const FR_POB = [
  "Yaoundé", "Obala", "Mbalmayo", "Bafia", "Ebolowa", "Sangmélima", "Douala",
  "Edéa", "Nkongsamba", "Bafoussam", "Dschang", "Bertoua", "Ngaoundéré",
];

const EN_MALE_FIRST = [
  "Divine", "Terence", "Clovis", "Cletus", "Emmanuel", "Valery", "Fru",
  "Ashu", "Che", "Tabe", "Enow", "Ndip", "Agbor", "Manyi", "Nfor", "Tanyi",
  "Ojong", "Egbe", "Besong", "Arrey", "Ako", "Godlove", "Ferdinand", "Roland",
];
const EN_FEMALE_FIRST = [
  "Comfort", "Delphine", "Glory", "Precious", "Ruth", "Miriam", "Blessing",
  "Confidence", "Patience", "Faith", "Mercy", "Grace", "Christy", "Vera",
  "Neh", "Fri", "Nalova", "Manka", "Bih", "Ivo", "Suiven", "Lum",
];
const EN_LAST = [
  "Nkeng", "Fru", "Tabe", "Ashu", "Che", "Ndip", "Agbor", "Manyi", "Nfor",
  "Tanyi", "Ojong", "Egbe", "Besong", "Arrey", "Ako", "Mbua", "Achu", "Ngwa",
  "Fonki", "Ngassa", "Ndifor", "Akem", "Tabi", "Ebot", "Efande", "Enanga",
];
const EN_POB = [
  "Bamenda", "Buea", "Limbe", "Kumba", "Mamfe", "Kumbo", "Ndop", "Wum",
  "Fontem", "Tiko", "Muyuka",
];

const LEVEL_BASE_AGE: Record<string, number> = {
  "6ème": 11,
  "5ème": 12,
  "4ème": 13,
  "3ème": 14,
  "2nde": 15,
  "1ère": 16,
  Tle: 17,
  "Form 1": 11,
  "Form 2": 12,
  "Form 3": 13,
  "Form 4": 14,
  "Form 5": 15,
  "Lower Sixth": 16,
  "Upper Sixth": 17,
};

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomDob(level: string, referenceYear: number): Date {
  const base = LEVEL_BASE_AGE[level] ?? 15;
  // ~15% of students are a year older (repeaters), matching real distributions.
  const age = base + (Math.random() < 0.15 ? 1 : 0);
  const year = referenceYear - age;
  const month = 1 + Math.floor(Math.random() * 12);
  const day = 1 + Math.floor(Math.random() * 28);
  return new Date(Date.UTC(year, month - 1, day));
}

async function main() {
  const establishment = await prisma.establishment.findFirst();
  if (!establishment) {
    console.error("No establishment found. Run `npm run prisma:seed` first.");
    process.exit(1);
  }

  const year = await prisma.schoolYear.findFirst({
    where: { establishmentId: establishment.id, isCurrent: true },
  });
  if (!year) {
    console.error(
      "No current school year. Mark one as current in Settings first."
    );
    process.exit(1);
  }

  const classes = await prisma.class.findMany({
    where: { schoolYearId: year.id },
    include: { section: true },
    orderBy: { name: "asc" },
  });
  if (classes.length === 0) {
    console.error("No classes found. Run `npm run seed:classes` first.");
    process.exit(1);
  }

  const yearShort = String(year.startDate.getUTCFullYear()).slice(-2);
  let totalCreated = 0;

  for (const klass of classes) {
    const isFr = klass.section.code === "FR";
    const prefix = `${isFr ? "FR" : "EN"}${yearShort}-`;

    const existingCount = await prisma.enrollment.count({
      where: { classId: klass.id, schoolYearId: year.id },
    });
    const toCreate = TARGET_PER_CLASS - existingCount;
    if (toCreate <= 0) {
      console.log(`${klass.name}: already has ${existingCount}, skipping.`);
      continue;
    }

    const lastStudent = await prisma.student.findFirst({
      where: {
        establishmentId: establishment.id,
        matricule: { startsWith: prefix },
      },
      orderBy: { matricule: "desc" },
    });
    let seq = lastStudent
      ? parseInt(lastStudent.matricule.slice(prefix.length), 10)
      : 0;

    const firstNames = isFr ? FR_MALE_FIRST : EN_MALE_FIRST;
    const firstNamesF = isFr ? FR_FEMALE_FIRST : EN_FEMALE_FIRST;
    const lastNames = isFr ? FR_LAST : EN_LAST;
    const birthPlaces = isFr ? FR_POB : EN_POB;

    const studentsData = Array.from({ length: toCreate }, () => {
      seq++;
      const gender = Math.random() < 0.5 ? "M" : "F";
      return {
        establishmentId: establishment.id,
        matricule: `${prefix}${String(seq).padStart(4, "0")}`,
        firstName: gender === "M" ? pick(firstNames) : pick(firstNamesF),
        lastName: pick(lastNames),
        gender,
        dob: randomDob(klass.level, year.startDate.getUTCFullYear()),
        pob: pick(birthPlaces),
      };
    });

    await prisma.student.createMany({ data: studentsData });

    const created = await prisma.student.findMany({
      where: {
        establishmentId: establishment.id,
        matricule: { in: studentsData.map((s) => s.matricule) },
      },
      select: { id: true },
    });

    await prisma.enrollment.createMany({
      data: created.map((s) => ({
        studentId: s.id,
        classId: klass.id,
        schoolYearId: year.id,
      })),
      skipDuplicates: true,
    });

    totalCreated += created.length;
    console.log(
      `${klass.name}: +${created.length} students (total ${existingCount + created.length}/${TARGET_PER_CLASS}).`
    );
  }

  console.log(`Done. Total students created: ${totalCreated}.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
