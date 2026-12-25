-- CreateEnum
CREATE TYPE "StudentAlertKind" AS ENUM ('grades', 'absences');

-- CreateTable
CREATE TABLE "StudentAlert" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "kind" "StudentAlertKind" NOT NULL,
    "key" TEXT NOT NULL,
    "before" DECIMAL(4,2),
    "after" DECIMAL(4,2),
    "days" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "handledAt" TIMESTAMP(3),

    CONSTRAINT "StudentAlert_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StudentAlert_classId_handledAt_idx" ON "StudentAlert"("classId", "handledAt");

-- CreateIndex
CREATE UNIQUE INDEX "StudentAlert_studentId_kind_key_key" ON "StudentAlert"("studentId", "kind", "key");

-- AddForeignKey
ALTER TABLE "StudentAlert" ADD CONSTRAINT "StudentAlert_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentAlert" ADD CONSTRAINT "StudentAlert_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

