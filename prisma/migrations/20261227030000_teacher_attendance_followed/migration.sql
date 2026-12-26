-- AlterTable
ALTER TABLE "TeacherAttendanceSettings" ADD COLUMN     "followedIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
