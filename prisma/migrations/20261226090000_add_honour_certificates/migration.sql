-- CreateEnum
CREATE TYPE "StampKind" AS ENUM ('signature', 'seal');

-- AlterEnum
ALTER TYPE "NotificationEvent" ADD VALUE 'honour_roll';

-- CreateTable
CREATE TABLE "SchoolStamp" (
    "establishmentId" TEXT NOT NULL,
    "kind" "StampKind" NOT NULL,
    "data" BYTEA NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SchoolStamp_pkey" PRIMARY KEY ("establishmentId","kind")
);

-- CreateTable
CREATE TABLE "GradeValidation" (
    "classId" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "validatedById" TEXT,
    "validatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GradeValidation_pkey" PRIMARY KEY ("classId","termId")
);

-- CreateTable
CREATE TABLE "HonourCertificate" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "average" DECIMAL(4,2) NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "HonourCertificate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HonourCertificate_classId_termId_idx" ON "HonourCertificate"("classId", "termId");

-- CreateIndex
CREATE UNIQUE INDEX "HonourCertificate_studentId_termId_key" ON "HonourCertificate"("studentId", "termId");

-- AddForeignKey
ALTER TABLE "SchoolStamp" ADD CONSTRAINT "SchoolStamp_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "Establishment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GradeValidation" ADD CONSTRAINT "GradeValidation_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GradeValidation" ADD CONSTRAINT "GradeValidation_termId_fkey" FOREIGN KEY ("termId") REFERENCES "Term"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HonourCertificate" ADD CONSTRAINT "HonourCertificate_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HonourCertificate" ADD CONSTRAINT "HonourCertificate_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HonourCertificate" ADD CONSTRAINT "HonourCertificate_termId_fkey" FOREIGN KEY ("termId") REFERENCES "Term"("id") ON DELETE CASCADE ON UPDATE CASCADE;
