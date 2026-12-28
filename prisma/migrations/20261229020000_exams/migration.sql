-- CreateEnum
CREATE TYPE "ExamPart" AS ENUM ('paper', 'correction', 'marking');

-- AlterEnum
ALTER TYPE "NotificationEvent" ADD VALUE 'exam_sent';

-- AlterEnum
ALTER TYPE "TrashKind" ADD VALUE 'exam';

-- CreateTable
CREATE TABLE "Exam" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "sequenceId" TEXT,
    "title" TEXT NOT NULL,
    "heldOn" DATE NOT NULL,
    "advice" TEXT,
    "sendPaper" BOOLEAN NOT NULL DEFAULT true,
    "sendCorrection" BOOLEAN NOT NULL DEFAULT true,
    "sendGrades" BOOLEAN NOT NULL DEFAULT true,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Exam_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamPage" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "part" "ExamPart" NOT NULL,
    "position" INTEGER NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "size" INTEGER NOT NULL,
    "fileId" TEXT NOT NULL,

    CONSTRAINT "ExamPage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamFamily" (
    "examId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "readAt" TIMESTAMP(3),

    CONSTRAINT "ExamFamily_pkey" PRIMARY KEY ("examId","studentId")
);

-- CreateIndex
CREATE INDEX "Exam_staffId_heldOn_idx" ON "Exam"("staffId", "heldOn");

-- CreateIndex
CREATE UNIQUE INDEX "ExamPage_fileId_key" ON "ExamPage"("fileId");

-- CreateIndex
CREATE INDEX "ExamPage_examId_part_position_idx" ON "ExamPage"("examId", "part", "position");

-- CreateIndex
CREATE INDEX "ExamFamily_studentId_idx" ON "ExamFamily"("studentId");

-- AddForeignKey
ALTER TABLE "Exam" ADD CONSTRAINT "Exam_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "Establishment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Exam" ADD CONSTRAINT "Exam_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Exam" ADD CONSTRAINT "Exam_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Exam" ADD CONSTRAINT "Exam_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Exam" ADD CONSTRAINT "Exam_sequenceId_fkey" FOREIGN KEY ("sequenceId") REFERENCES "Sequence"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamPage" ADD CONSTRAINT "ExamPage_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamPage" ADD CONSTRAINT "ExamPage_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "StoredFile"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamFamily" ADD CONSTRAINT "ExamFamily_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamFamily" ADD CONSTRAINT "ExamFamily_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

