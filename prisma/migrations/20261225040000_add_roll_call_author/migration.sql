-- AlterTable
ALTER TABLE "AttendanceRecord" ADD COLUMN "recordedByRole" "UserRole",
ADD COLUMN "subjectId" TEXT;

-- AddForeignKey
ALTER TABLE "AttendanceRecord" ADD CONSTRAINT "AttendanceRecord_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE SET NULL ON UPDATE CASCADE;
