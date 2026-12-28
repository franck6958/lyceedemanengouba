/*
 * Made-up phone numbers for the teachers who have none, until the real ones are
 * known. A number already recorded is never replaced.
 *
 *   npx tsx --env-file=<file> scripts/placeholder-phones.ts          (only counts)
 *   npx tsx --env-file=<file> scripts/placeholder-phones.ts fill
 *   npx tsx --env-file=<file> scripts/placeholder-phones.ts remove   (all of them)
 *
 * They all start with +237 600 02, like the other sample numbers of the site
 * (+237 600 0…): easy to recognise, and to remove before SMS are turned on.
 */
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client";

const PREFIX = "+237 600 02 ";
const LIMIT = 10_000;

const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: process.env.DIRECT_URL || process.env.DATABASE_URL,
  }),
});

/** 1 → "+237 600 02 00 01" */
const numberOf = (n: number) =>
  PREFIX + String(n).padStart(4, "0").replace(/(..)(..)/, "$1 $2");

async function main() {
  const command = process.argv[2] ?? "count";
  if (!["count", "fill", "remove"].includes(command)) {
    throw new Error(`Unknown command: ${command}`);
  }
  if (command === "remove") {
    const { count } = await prisma.staff.updateMany({
      where: { phone: { startsWith: PREFIX } },
      data: { phone: null },
    });
    console.log(`${count} made-up numbers removed.`);
    return;
  }

  await prisma.$transaction(async (tx) => {
    const teachers = await tx.staff.findMany({
      where: { userLink: { role: "enseignant" } },
      select: { id: true, phone: true },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }, { id: "asc" }],
    });
    const without = teachers.filter((s) => !s.phone?.trim());
    console.log(`${teachers.length} teachers, ${without.length} without a number.`);
    if (command === "count") return;

    const taken = new Set(
      (
        await tx.staff.findMany({
          where: { phone: { startsWith: PREFIX } },
          select: { phone: true },
        })
      ).map((s) => s.phone)
    );
    let n = 0;
    for (const { id } of without) {
      do n += 1;
      while (taken.has(numberOf(n)));
      if (n >= LIMIT) throw new Error("No made-up number left");
      await tx.staff.update({ where: { id }, data: { phone: numberOf(n) } });
    }
    console.log(`${without.length} made-up numbers given.`);
  }, { timeout: 60_000 });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
