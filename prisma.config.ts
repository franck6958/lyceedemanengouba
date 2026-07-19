import { config } from "dotenv";
import { defineConfig, env } from "prisma/config";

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
    url: env("DIRECT_URL"),
  },
});
