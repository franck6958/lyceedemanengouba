-- CreateEnum
CREATE TYPE "LessonKind" AS ENUM ('course', 'tutorial', 'practical', 'assessment', 'correction', 'remediation');

-- CreateEnum
CREATE TYPE "LessonStatus" AS ENUM ('draft', 'signed', 'visaed');

-- CreateEnum
CREATE TYPE "ReviewDecision" AS ENUM ('visaed', 'returned');

-- CreateEnum
CREATE TYPE "CorrectionStatus" AS ENUM ('pending', 'accepted', 'refused');

-- CreateEnum
CREATE TYPE "SyllabusEntry" AS ENUM ('life', 'work');

-- AlterEnum
ALTER TYPE "UserRole" ADD VALUE 'inspecteur';

-- AlterTable
ALTER TABLE "Lesson" ADD COLUMN     "validFrom" DATE;

-- AlterTable
ALTER TABLE "LessonNote" ADD COLUMN     "absentCount" INTEGER,
ADD COLUMN     "clientId" TEXT,
ADD COLUMN     "completed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "context" TEXT,
ADD COLUMN     "deviceSignedAt" TIMESTAMP(3),
ADD COLUMN     "endTime" TEXT,
ADD COLUMN     "enrolledCount" INTEGER,
ADD COLUMN     "expectedAction" TEXT,
ADD COLUMN     "kind" "LessonKind" NOT NULL DEFAULT 'course',
ADD COLUMN     "lastMutationId" TEXT,
ADD COLUMN     "materials" TEXT,
ADD COLUMN     "observations" TEXT,
ADD COLUMN     "remediation" TEXT,
ADD COLUMN     "resources" TEXT,
ADD COLUMN     "sequenceId" TEXT,
ADD COLUMN     "signedAt" TIMESTAMP(3),
ADD COLUMN     "startTime" TEXT,
ADD COLUMN     "status" "LessonStatus" NOT NULL DEFAULT 'draft',
ADD COLUMN     "steps" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "syllabusLessonId" TEXT,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "visaedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Sequence" ADD COLUMN     "endsOn" DATE,
ADD COLUMN     "startsOn" DATE;

-- CreateTable
CREATE TABLE "LessonReview" (
    "id" TEXT NOT NULL,
    "noteId" TEXT NOT NULL,
    "reviewerId" TEXT,
    "decision" "ReviewDecision" NOT NULL,
    "remark" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LessonReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LessonComment" (
    "id" TEXT NOT NULL,
    "noteId" TEXT NOT NULL,
    "authorId" TEXT,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LessonComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LessonRevision" (
    "id" TEXT NOT NULL,
    "noteId" TEXT NOT NULL,
    "authorId" TEXT,
    "reason" TEXT NOT NULL,
    "content" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LessonRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LessonCorrection" (
    "id" TEXT NOT NULL,
    "noteId" TEXT NOT NULL,
    "authorId" TEXT,
    "reason" TEXT NOT NULL,
    "before" JSONB NOT NULL,
    "after" JSONB NOT NULL,
    "status" "CorrectionStatus" NOT NULL DEFAULT 'pending',
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LessonCorrection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Syllabus" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "schoolYearId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "entry" "SyllabusEntry" NOT NULL DEFAULT 'life',
    "source" TEXT,
    "validatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Syllabus_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyllabusModule" (
    "id" TEXT NOT NULL,
    "syllabusId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "situationFamily" TEXT,

    CONSTRAINT "SyllabusModule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyllabusLesson" (
    "id" TEXT NOT NULL,
    "moduleId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "isPractical" BOOLEAN NOT NULL DEFAULT false,
    "plannedHours" DECIMAL(5,2),
    "sequenceRank" INTEGER,
    "plannedOn" DATE,
    "context" TEXT,
    "expectedAction" TEXT,
    "resources" TEXT,

    CONSTRAINT "SyllabusLesson_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProgressionItem" (
    "classId" TEXT NOT NULL,
    "syllabusLessonId" TEXT NOT NULL,
    "plannedOn" DATE NOT NULL,

    CONSTRAINT "ProgressionItem_pkey" PRIMARY KEY ("classId","syllabusLessonId")
);

-- CreateTable
CREATE TABLE "SubjectLead" (
    "staffId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,

    CONSTRAINT "SubjectLead_pkey" PRIMARY KEY ("staffId","subjectId")
);

-- CreateTable
CREATE TABLE "InspectorAccess" (
    "userId" TEXT NOT NULL,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE NOT NULL,
    "grantedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InspectorAccess_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "LessonBookSettings" (
    "establishmentId" TEXT NOT NULL,
    "trackedFrom" DATE NOT NULL DEFAULT CURRENT_DATE,
    "signatureDelayHours" INTEGER NOT NULL DEFAULT 24,
    "lateLessonThreshold" INTEGER NOT NULL DEFAULT 1,
    "periodMinutes" INTEGER,

    CONSTRAINT "LessonBookSettings_pkey" PRIMARY KEY ("establishmentId")
);

-- CreateTable
CREATE TABLE "PastLesson" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "staffId" TEXT,
    "dayOfWeek" INTEGER NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "validFrom" DATE,
    "validTo" DATE NOT NULL,

    CONSTRAINT "PastLesson_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LessonReview_noteId_createdAt_idx" ON "LessonReview"("noteId", "createdAt");

-- CreateIndex
CREATE INDEX "LessonComment_noteId_createdAt_idx" ON "LessonComment"("noteId", "createdAt");

-- CreateIndex
CREATE INDEX "LessonRevision_noteId_createdAt_idx" ON "LessonRevision"("noteId", "createdAt");

-- CreateIndex
CREATE INDEX "LessonCorrection_noteId_status_idx" ON "LessonCorrection"("noteId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Syllabus_schoolYearId_subjectId_level_key" ON "Syllabus"("schoolYearId", "subjectId", "level");

-- CreateIndex
CREATE UNIQUE INDEX "SyllabusModule_syllabusId_order_key" ON "SyllabusModule"("syllabusId", "order");

-- CreateIndex
CREATE INDEX "SyllabusLesson_moduleId_number_idx" ON "SyllabusLesson"("moduleId", "number");

-- CreateIndex
CREATE INDEX "PastLesson_establishmentId_validTo_idx" ON "PastLesson"("establishmentId", "validTo");

-- CreateIndex
CREATE UNIQUE INDEX "LessonNote_clientId_key" ON "LessonNote"("clientId");

-- CreateIndex
CREATE INDEX "LessonNote_establishmentId_status_date_idx" ON "LessonNote"("establishmentId", "status", "date");

-- CreateIndex
CREATE UNIQUE INDEX "LessonNote_staffId_classId_subjectId_date_startTime_key" ON "LessonNote"("staffId", "classId", "subjectId", "date", "startTime");

-- AddForeignKey
ALTER TABLE "LessonNote" ADD CONSTRAINT "LessonNote_sequenceId_fkey" FOREIGN KEY ("sequenceId") REFERENCES "Sequence"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonNote" ADD CONSTRAINT "LessonNote_syllabusLessonId_fkey" FOREIGN KEY ("syllabusLessonId") REFERENCES "SyllabusLesson"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonReview" ADD CONSTRAINT "LessonReview_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "LessonNote"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonReview" ADD CONSTRAINT "LessonReview_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonComment" ADD CONSTRAINT "LessonComment_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "LessonNote"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonComment" ADD CONSTRAINT "LessonComment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonRevision" ADD CONSTRAINT "LessonRevision_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "LessonNote"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonRevision" ADD CONSTRAINT "LessonRevision_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonCorrection" ADD CONSTRAINT "LessonCorrection_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "LessonNote"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonCorrection" ADD CONSTRAINT "LessonCorrection_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonCorrection" ADD CONSTRAINT "LessonCorrection_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Syllabus" ADD CONSTRAINT "Syllabus_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "Establishment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Syllabus" ADD CONSTRAINT "Syllabus_schoolYearId_fkey" FOREIGN KEY ("schoolYearId") REFERENCES "SchoolYear"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Syllabus" ADD CONSTRAINT "Syllabus_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SyllabusModule" ADD CONSTRAINT "SyllabusModule_syllabusId_fkey" FOREIGN KEY ("syllabusId") REFERENCES "Syllabus"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SyllabusLesson" ADD CONSTRAINT "SyllabusLesson_moduleId_fkey" FOREIGN KEY ("moduleId") REFERENCES "SyllabusModule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressionItem" ADD CONSTRAINT "ProgressionItem_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressionItem" ADD CONSTRAINT "ProgressionItem_syllabusLessonId_fkey" FOREIGN KEY ("syllabusLessonId") REFERENCES "SyllabusLesson"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubjectLead" ADD CONSTRAINT "SubjectLead_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubjectLead" ADD CONSTRAINT "SubjectLead_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InspectorAccess" ADD CONSTRAINT "InspectorAccess_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonBookSettings" ADD CONSTRAINT "LessonBookSettings_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "Establishment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PastLesson" ADD CONSTRAINT "PastLesson_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "Establishment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PastLesson" ADD CONSTRAINT "PastLesson_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PastLesson" ADD CONSTRAINT "PastLesson_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PastLesson" ADD CONSTRAINT "PastLesson_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- What was noted before signatures existed is already seen by families: it
-- stays so, as signed.
UPDATE "LessonNote" SET "status" = 'signed', "signedAt" = "createdAt";

-- The book is expected to be kept from the day this is installed; the
-- direction can move that date.
INSERT INTO "LessonBookSettings" ("establishmentId") SELECT "id" FROM "Establishment";
