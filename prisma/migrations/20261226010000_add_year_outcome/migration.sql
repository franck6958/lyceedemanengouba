-- CreateEnum
CREATE TYPE "YearOutcome" AS ENUM ('promoted', 'repeating', 'leaving');

-- AlterTable
ALTER TABLE "Enrollment" ADD COLUMN "outcome" "YearOutcome";
