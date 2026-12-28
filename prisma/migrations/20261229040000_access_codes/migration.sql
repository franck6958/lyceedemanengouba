-- CreateEnum
CREATE TYPE "AccessCodeKind" AS ENUM ('pupil', 'parent');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "phone" TEXT,
ALTER COLUMN "email" DROP NOT NULL;

-- CreateTable
CREATE TABLE "AccessCode" (
    "studentId" TEXT NOT NULL,
    "kind" "AccessCodeKind" NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usedAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),

    CONSTRAINT "AccessCode_pkey" PRIMARY KEY ("studentId","kind")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

-- AddForeignKey
ALTER TABLE "AccessCode" ADD CONSTRAINT "AccessCode_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- An account opened with a code may have no e-mail: the log still says who.
CREATE OR REPLACE FUNCTION "audit_actor_label"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW."actorLabel" := (
    SELECT COALESCE(u."email", s."matricule", u."phone", u."id") || ' (' || u."role"::text || ')'
    FROM "User" u LEFT JOIN "Student" s ON s."id" = u."studentId"
    WHERE u."id" = NEW."actorUserId"
  );
  RETURN NEW;
END $$;
