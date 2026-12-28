/*
 * One class for each second language next to the classes of 4ème, 3ème, 2nde A,
 * 1ère A and Tle A. Each gets the subjects, coefficients and fees of the class it
 * stands next to. Only adds: a class already there is left as it is.
 *
 *   npx tsx --env-file=<file> scripts/add-language-classes.ts       (only says what is missing)
 *   npx tsx --env-file=<file> scripts/add-language-classes.ts add
 */
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client";

const BESIDE = ["4ème", "3ème", "2nde A", "1ère A", "Tle A"];
const LANGUAGES = ["All", "Esp", "Chi", "Arb"];

const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: process.env.DIRECT_URL || process.env.DATABASE_URL,
  }),
});

async function main() {
  const command = process.argv[2] ?? "check";
  if (!["check", "add"].includes(command)) throw new Error(`Unknown command: ${command}`);
  await prisma.$transaction(
    async (tx) => {
      const years = await tx.schoolYear.findMany({
        where: { isCurrent: true },
        select: { id: true, establishmentId: true },
      });
      if (years.length !== 1) throw new Error(`${years.length} current years, expected 1`);
      const [{ id: schoolYearId, establishmentId }] = years;
      const classes = await tx.class.findMany({
        where: { schoolYearId, section: { code: "FR" } },
        select: {
          name: true, level: true, sectionId: true, capacity: true,
          classSubjects: { select: { subjectId: true, coefficient: true } },
          feeSchedules: { select: { category: true, amount: true } },
        },
      });
      for (const name of BESIDE) {
        const model = classes.find((c) => c.name === name);
        if (!model) throw new Error(`No class ${name}`);
        for (const language of LANGUAGES) {
          const full = `${name} ${language}`;
          if (classes.some((c) => c.name === full)) {
            console.log(`${full}: already there`);
            continue;
          }
          if (command === "add") {
            await tx.class.create({
              data: {
                establishmentId, schoolYearId, name: full,
                sectionId: model.sectionId, level: model.level, capacity: model.capacity,
                classSubjects: { create: model.classSubjects },
                feeSchedules: {
                  create: model.feeSchedules.map((f) => ({ ...f, establishmentId, schoolYearId })),
                },
              },
            });
          }
          console.log(
            `${full}: ${command === "add" ? "added" : "missing"}, ${model.classSubjects.length} subjects, ${model.feeSchedules.length} fees`
          );
        }
      }
    },
    { timeout: 60_000, maxWait: 20_000 }
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
