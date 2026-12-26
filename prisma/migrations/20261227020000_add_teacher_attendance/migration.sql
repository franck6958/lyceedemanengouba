-- CreateEnum
CREATE TYPE "TeacherSessionStatus" AS ENUM ('present', 'late', 'to_confirm', 'awaiting', 'under_review', 'justified', 'unjustified', 'cancelled');

-- CreateEnum
CREATE TYPE "TeacherAttendanceMode" AS ENUM ('off', 'trial', 'live');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationEvent" ADD VALUE 'teacher_absence_alert';
ALTER TYPE "NotificationEvent" ADD VALUE 'teacher_absence_notice';
ALTER TYPE "NotificationEvent" ADD VALUE 'teacher_absence_reminder';
ALTER TYPE "NotificationEvent" ADD VALUE 'teacher_absence_update';
ALTER TYPE "NotificationEvent" ADD VALUE 'teacher_excuse_received';
ALTER TYPE "NotificationEvent" ADD VALUE 'teacher_excuse_answered';

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "href" TEXT,
ADD COLUMN     "sessionId" TEXT,
ADD COLUMN     "userId" TEXT;

-- AlterTable
ALTER TABLE "Staff" ADD COLUMN     "civility" TEXT;

-- CreateTable
CREATE TABLE "Room" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "codeVersion" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Room_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LessonChange" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "newDate" DATE,
    "newStartTime" TEXT,
    "newEndTime" TEXT,
    "newRoom" TEXT,
    "reason" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LessonChange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeacherSession" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "room" TEXT,
    "date" DATE NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "status" "TeacherSessionStatus" NOT NULL,
    "lateMinutes" INTEGER,
    "alertedAt" TIMESTAMP(3),
    "confirmedAt" TIMESTAMP(3),
    "confirmedById" TEXT,
    "messageAt" TIMESTAMP(3),
    "remindAt" TIMESTAMP(3),
    "remindedAt" TIMESTAMP(3),
    "dueAt" TIMESTAMP(3),
    "note" TEXT,
    "excuseId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TeacherSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeacherCheckIn" (
    "id" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "sessionId" TEXT,
    "roomId" TEXT,
    "at" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "offline" BOOLEAN NOT NULL DEFAULT false,
    "distance" INTEGER,
    "accuracy" INTEGER,
    "doubts" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "accepted" BOOLEAN NOT NULL DEFAULT true,
    "deviceId" TEXT,
    "byUserId" TEXT,
    "checkedAt" TIMESTAMP(3),

    CONSTRAINT "TeacherCheckIn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeacherDevice" (
    "id" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "trustedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeacherDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeacherExcuse" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "reason" TEXT NOT NULL,
    "comment" TEXT,
    "proof" BYTEA,
    "proofType" TEXT,
    "status" "ExcuseStatus" NOT NULL DEFAULT 'pending',
    "reply" TEXT,
    "answeredById" TEXT,
    "answeredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeacherExcuse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeacherAttendanceSettings" (
    "establishmentId" TEXT NOT NULL,
    "mode" "TeacherAttendanceMode" NOT NULL DEFAULT 'off',
    "since" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "earlyMinutes" INTEGER NOT NULL DEFAULT 10,
    "lateMinutes" INTEGER NOT NULL DEFAULT 5,
    "alertMinutes" INTEGER NOT NULL DEFAULT 15,
    "autoConfirmMinutes" INTEGER NOT NULL DEFAULT 10,
    "reminderHours" INTEGER NOT NULL DEFAULT 24,
    "justifyHours" INTEGER NOT NULL DEFAULT 48,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "radius" INTEGER NOT NULL DEFAULT 200,
    "lastRunAt" TIMESTAMP(3),

    CONSTRAINT "TeacherAttendanceSettings_pkey" PRIMARY KEY ("establishmentId")
);

-- CreateIndex
CREATE UNIQUE INDEX "Room_establishmentId_name_key" ON "Room"("establishmentId", "name");

-- CreateIndex
CREATE INDEX "LessonChange_establishmentId_newDate_idx" ON "LessonChange"("establishmentId", "newDate");

-- CreateIndex
CREATE UNIQUE INDEX "LessonChange_classId_date_startTime_key" ON "LessonChange"("classId", "date", "startTime");

-- CreateIndex
CREATE INDEX "TeacherSession_establishmentId_date_idx" ON "TeacherSession"("establishmentId", "date");

-- CreateIndex
CREATE INDEX "TeacherSession_establishmentId_status_idx" ON "TeacherSession"("establishmentId", "status");

-- CreateIndex
CREATE INDEX "TeacherSession_excuseId_idx" ON "TeacherSession"("excuseId");

-- CreateIndex
CREATE UNIQUE INDEX "TeacherSession_staffId_classId_date_startTime_key" ON "TeacherSession"("staffId", "classId", "date", "startTime");

-- CreateIndex
CREATE INDEX "TeacherCheckIn_staffId_at_idx" ON "TeacherCheckIn"("staffId", "at");

-- CreateIndex
CREATE INDEX "TeacherCheckIn_sessionId_idx" ON "TeacherCheckIn"("sessionId");

-- CreateIndex
CREATE INDEX "TeacherDevice_keyHash_idx" ON "TeacherDevice"("keyHash");

-- CreateIndex
CREATE UNIQUE INDEX "TeacherDevice_staffId_keyHash_key" ON "TeacherDevice"("staffId", "keyHash");

-- CreateIndex
CREATE INDEX "TeacherExcuse_establishmentId_status_idx" ON "TeacherExcuse"("establishmentId", "status");

-- CreateIndex
CREATE INDEX "TeacherExcuse_staffId_idx" ON "TeacherExcuse"("staffId");

-- CreateIndex
CREATE INDEX "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_sessionId_idx" ON "Notification"("sessionId");

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "TeacherSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Room" ADD CONSTRAINT "Room_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "Establishment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonChange" ADD CONSTRAINT "LessonChange_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "Establishment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonChange" ADD CONSTRAINT "LessonChange_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonChange" ADD CONSTRAINT "LessonChange_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonChange" ADD CONSTRAINT "LessonChange_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherSession" ADD CONSTRAINT "TeacherSession_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "Establishment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherSession" ADD CONSTRAINT "TeacherSession_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherSession" ADD CONSTRAINT "TeacherSession_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherSession" ADD CONSTRAINT "TeacherSession_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherSession" ADD CONSTRAINT "TeacherSession_excuseId_fkey" FOREIGN KEY ("excuseId") REFERENCES "TeacherExcuse"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherCheckIn" ADD CONSTRAINT "TeacherCheckIn_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherCheckIn" ADD CONSTRAINT "TeacherCheckIn_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "TeacherSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherCheckIn" ADD CONSTRAINT "TeacherCheckIn_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherCheckIn" ADD CONSTRAINT "TeacherCheckIn_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "TeacherDevice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherDevice" ADD CONSTRAINT "TeacherDevice_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherExcuse" ADD CONSTRAINT "TeacherExcuse_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "Establishment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherExcuse" ADD CONSTRAINT "TeacherExcuse_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherAttendanceSettings" ADD CONSTRAINT "TeacherAttendanceSettings_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "Establishment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

