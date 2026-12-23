-- AlterTable
ALTER TABLE "Class" ADD COLUMN     "mainTeacherId" TEXT;

-- AlterTable
ALTER TABLE "ReportCardRemark" ADD COLUMN     "absenceHours" DECIMAL(6,2),
ADD COLUMN     "conductBlame" BOOLEAN,
ADD COLUMN     "conductWarning" BOOLEAN,
ADD COLUMN     "congratulations" BOOLEAN,
ADD COLUMN     "detentionHours" DECIMAL(6,2),
ADD COLUMN     "encouragements" BOOLEAN,
ADD COLUMN     "exclusionDays" DECIMAL(6,2),
ADD COLUMN     "honourRoll" BOOLEAN,
ADD COLUMN     "unjustifiedHours" DECIMAL(6,2),
ADD COLUMN     "workBlame" BOOLEAN;

-- AddForeignKey
ALTER TABLE "Class" ADD CONSTRAINT "Class_mainTeacherId_fkey" FOREIGN KEY ("mainTeacherId") REFERENCES "Staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;
