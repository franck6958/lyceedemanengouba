// One-off script: creates the first super_admin account and links it to the
// (single, V1) establishment. Requires DATABASE_URL to be set in .env.local.
//
// Usage:
//   npx tsx --env-file=.env.local scripts/bootstrap-admin.ts admin@example.com "StrongPassw0rd!"

import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client";

const [email, password] = process.argv.slice(2);

if (!email || !password) {
  console.error(
    'Usage: npx tsx --env-file=.env.local scripts/bootstrap-admin.ts <email> "<password>"'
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
  const establishment = await prisma.establishment.findFirst();
  if (!establishment) {
    console.error("Could not find the establishment. Run the seed first.");
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      establishmentId: establishment.id,
      role: "super_admin",
    },
  });

  console.log(
    `super_admin account created for ${user.email} on establishment "${establishment.name}".`
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
