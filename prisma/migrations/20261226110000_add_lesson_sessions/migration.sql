-- CreateEnum
CREATE TYPE "LessonKind" AS ENUM ('lesson', 'exercises', 'practical', 'assessment', 'correction', 'remediation');

-- CreateEnum
CREATE TYPE "LessonStatus" AS ENUM ('draft', 'signed', 'visaed');

-- CreateEnum
CREATE TYPE "LessonDecision" AS ENUM ('visaed', 'returned');

-- AlterTable
ALTER TABLE "Establishment" ADD COLUMN     "lessonBookSince" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "LessonNote" ADD COLUMN     "absentCount" INTEGER,
ADD COLUMN     "context" TEXT,
ADD COLUMN     "endTime" TEXT,
ADD COLUMN     "enrolledCount" INTEGER,
ADD COLUMN     "expectedAction" TEXT,
ADD COLUMN     "kind" "LessonKind" NOT NULL DEFAULT 'lesson',
ADD COLUMN     "materials" TEXT,
ADD COLUMN     "observations" TEXT,
ADD COLUMN     "remediation" TEXT,
ADD COLUMN     "resources" TEXT,
ADD COLUMN     "sequenceId" TEXT,
ADD COLUMN     "signedAt" TIMESTAMP(3),
ADD COLUMN     "startTime" TEXT,
ADD COLUMN     "status" "LessonStatus" NOT NULL DEFAULT 'draft',
ADD COLUMN     "steps" JSONB,
ADD COLUMN     "title" TEXT,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "visaedAt" TIMESTAMP(3),
ADD COLUMN     "visaedById" TEXT;

-- CreateTable
CREATE TABLE "LessonReview" (
    "id" TEXT NOT NULL,
    "noteId" TEXT NOT NULL,
    "reviewerId" TEXT,
    "decision" "LessonDecision" NOT NULL,
    "remark" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LessonReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LessonCorrection" (
    "id" TEXT NOT NULL,
    "noteId" TEXT NOT NULL,
    "authorId" TEXT,
    "reason" TEXT NOT NULL,
    "before" JSONB NOT NULL,
    "after" JSONB NOT NULL,
    "status" "ExcuseStatus" NOT NULL DEFAULT 'pending',
    "reply" TEXT,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LessonCorrection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LessonReview_noteId_idx" ON "LessonReview"("noteId");

-- CreateIndex
CREATE INDEX "LessonCorrection_noteId_idx" ON "LessonCorrection"("noteId");

-- CreateIndex
CREATE INDEX "LessonCorrection_status_idx" ON "LessonCorrection"("status");

-- CreateIndex
CREATE INDEX "LessonNote_establishmentId_status_date_idx" ON "LessonNote"("establishmentId", "status", "date");

-- CreateIndex
CREATE UNIQUE INDEX "LessonNote_staffId_classId_subjectId_date_startTime_key" ON "LessonNote"("staffId", "classId", "subjectId", "date", "startTime");

-- AddForeignKey
ALTER TABLE "LessonNote" ADD CONSTRAINT "LessonNote_sequenceId_fkey" FOREIGN KEY ("sequenceId") REFERENCES "Sequence"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonNote" ADD CONSTRAINT "LessonNote_visaedById_fkey" FOREIGN KEY ("visaedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonReview" ADD CONSTRAINT "LessonReview_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "LessonNote"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonReview" ADD CONSTRAINT "LessonReview_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonCorrection" ADD CONSTRAINT "LessonCorrection_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "LessonNote"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonCorrection" ADD CONSTRAINT "LessonCorrection_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonCorrection" ADD CONSTRAINT "LessonCorrection_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Lessons already written were visible to families at once: they are signed.
UPDATE "LessonNote" SET "status" = 'signed', "signedAt" = "createdAt";
