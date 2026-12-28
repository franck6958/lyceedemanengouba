// Removes the second step of an account, for a super administrator who has lost
// both their phone and their recovery codes. Check who is asking first.
//
// Usage:
//   npx tsx --env-file=.env.local scripts/remove-second-factor.ts <email>

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client";

const email = process.argv[2];
if (!email || !process.env.DATABASE_URL) {
  console.error(
    "Usage: npx tsx --env-file=.env.local scripts/remove-second-factor.ts <email>"
  );
  process.exit(1);
}
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    console.error(`No account found for ${email}.`);
    process.exitCode = 1;
    return;
  }
  const [, { count }] = await prisma.$transaction([
    prisma.recoveryCode.deleteMany({ where: { userId: user.id } }),
    prisma.secondFactor.deleteMany({ where: { userId: user.id } }),
    prisma.auditLog.create({
      data: {
        establishmentId: user.establishmentId,
        action: "remove_second_factor",
        entityType: "user_account",
        entityId: user.id,
        metadata: { via: "script" },
      },
    }),
  ]);
  console.log(count ? "Second step removed." : "This account had no second step.");
}

main().finally(() => prisma.$disconnect());
