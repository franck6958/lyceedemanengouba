// Seeds the standard Cameroonian classes for both sections onto the current
// school year. Idempotent: existing classes (same year + section + name) are
// left untouched.
//
// Usage:
//   npx tsx --env-file=.env.local scripts/seed-classes.ts

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const DEFAULT_CAPACITY = 60;

// Section Francophone — enseignement secondaire général.
const FR_CLASSES: { level: string; name: string }[] = [
  // Premier cycle (pas de série)
  { level: "6ème", name: "6ème" },
  { level: "5ème", name: "5ème" },
  { level: "4ème", name: "4ème" },
  { level: "3ème", name: "3ème" },
  // Second cycle — séries
  { level: "2nde", name: "2nde A" },
  { level: "2nde", name: "2nde C" },
  { level: "1ère", name: "1ère A" },
  { level: "1ère", name: "1ère C" },
  { level: "1ère", name: "1ère D" },
  { level: "1ère", name: "1ère E" },
  { level: "1ère", name: "1ère TI" },
  { level: "Tle", name: "Tle A" },
  { level: "Tle", name: "Tle C" },
  { level: "Tle", name: "Tle D" },
  { level: "Tle", name: "Tle E" },
  { level: "Tle", name: "Tle TI" },
];

// Section Anglophone — general secondary & high school.
const EN_CLASSES: { level: string; name: string }[] = [
  // First cycle (GCE Ordinary Level)
  { level: "Form 1", name: "Form 1" },
  { level: "Form 2", name: "Form 2" },
  { level: "Form 3", name: "Form 3" },
  { level: "Form 4", name: "Form 4" },
  { level: "Form 5", name: "Form 5" },
  // Second cycle / high school (GCE Advanced Level) — streams
  { level: "Lower Sixth", name: "Lower Sixth Arts" },
  { level: "Lower Sixth", name: "Lower Sixth Science" },
  { level: "Lower Sixth", name: "Lower Sixth Commercial" },
  { level: "Upper Sixth", name: "Upper Sixth Arts" },
  { level: "Upper Sixth", name: "Upper Sixth Science" },
  { level: "Upper Sixth", name: "Upper Sixth Commercial" },
];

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

  const sections = await prisma.section.findMany({
    where: { establishmentId: establishment.id },
  });
  const fr = sections.find((s) => s.code === "FR");
  const en = sections.find((s) => s.code === "EN");
  if (!fr || !en) {
    console.error("Missing FR/EN sections. Run `npm run prisma:seed` first.");
    process.exit(1);
  }

  let created = 0;
  let skipped = 0;

  const seedSection = async (
    sectionId: string,
    list: { level: string; name: string }[]
  ) => {
    for (const item of list) {
      const existing = await prisma.class.findUnique({
        where: {
          schoolYearId_sectionId_name: {
            schoolYearId: year.id,
            sectionId,
            name: item.name,
          },
        },
      });
      if (existing) {
        skipped++;
        continue;
      }
      await prisma.class.create({
        data: {
          establishmentId: establishment.id,
          sectionId,
          schoolYearId: year.id,
          name: item.name,
          level: item.level,
          capacity: DEFAULT_CAPACITY,
        },
      });
      created++;
    }
  };

  await seedSection(fr.id, FR_CLASSES);
  await seedSection(en.id, EN_CLASSES);

  console.log(
    `Classes seeded on "${year.label}" — created: ${created}, already present: ${skipped}.`
  );
  console.log(
    `Francophone: ${FR_CLASSES.length} classes, Anglophone: ${EN_CLASSES.length} classes.`
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
