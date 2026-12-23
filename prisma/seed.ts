import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  const existing = await prisma.establishment.findFirst();
  if (existing) {
    console.log(`Establishment already seeded: ${existing.name}`);
    return;
  }

  const establishment = await prisma.establishment.create({
    data: {
      name: "Lycée Bilingue de Nkongsamba",
      address: "Nkongsamba, Moungo, Région du Littoral, Cameroun",
    },
  });

  await prisma.section.createMany({
    data: [
      {
        establishmentId: establishment.id,
        code: "FR",
        nameFr: "Section Francophone",
        nameEn: "Francophone Section",
      },
      {
        establishmentId: establishment.id,
        code: "EN",
        nameFr: "Section Anglophone",
        nameEn: "Anglophone Section",
      },
    ],
  });

  await prisma.schoolYear.create({
    data: {
      establishmentId: establishment.id,
      label: "2026-2027",
      startDate: new Date("2026-09-01"),
      endDate: new Date("2027-07-15"),
      isCurrent: true,
    },
  });

  console.log(`Seeded establishment "${establishment.name}" with 2 sections and the 2026-2027 school year.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
