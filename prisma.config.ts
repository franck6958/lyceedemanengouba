import { config } from "dotenv";
import { defineConfig } from "prisma/config";

config({ path: ".env.local" });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx --env-file=.env.local prisma/seed.ts",
  },
  datasource: {
    // The CLI (migrate) needs Neon's direct connection; the app itself uses
    // the pooled DATABASE_URL via the pg adapter in lib/prisma.ts.
    // Not required here: `prisma generate` runs at install time without a database.
    url: process.env.DIRECT_URL ?? "",
  },
});
