// Resets the password of an existing user account.
//
// Usage:
//   npx tsx --env-file=.env.local scripts/reset-password.ts <email> "<newPassword>"

import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client";

const [email, password] = process.argv.slice(2);

if (!email || !password) {
  console.error(
    'Usage: npx tsx --env-file=.env.local scripts/reset-password.ts <email> "<newPassword>"'
  );
  process.exit(1);
}

if (!process.env.DATABASE_URL) {
  console.error("Missing DATABASE_URL. Fill in .env.local first.");
  process.exit(1);
}

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    console.error(`No account found for ${email}.`);
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.user.update({ where: { email }, data: { passwordHash } });

  console.log(`Password reset for ${email} (role: ${user.role}).`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
