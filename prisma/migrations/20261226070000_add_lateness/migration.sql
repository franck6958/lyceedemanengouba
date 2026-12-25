-- AlterTable
ALTER TABLE "Term" ADD COLUMN     "startsOn" DATE;

-- AlterTable
ALTER TABLE "AttendanceRecord" ADD COLUMN     "late" BOOLEAN NOT NULL DEFAULT false;

