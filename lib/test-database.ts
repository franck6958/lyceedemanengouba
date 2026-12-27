import { prisma } from "@/lib/prisma";

/** Tests write and erase: only ever in a database whose name ends in "_test". */
export function assertTestDatabase() {
  if (!/_test(\?|$)/.test(process.env.DATABASE_URL ?? "")) {
    throw new Error("DATABASE_URL must name a database ending in _test");
  }
}

/** Financial entries and the audit log refuse any DELETE, even from a test. */
export async function emptyTestDatabase() {
  assertTestDatabase();
  await prisma.$executeRawUnsafe('TRUNCATE "Establishment" CASCADE');
}
