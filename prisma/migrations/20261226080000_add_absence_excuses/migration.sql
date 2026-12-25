-- CreateEnum
CREATE TYPE "ExcuseStatus" AS ENUM ('pending', 'accepted', 'refused');

-- CreateTable
CREATE TABLE "AbsenceExcuse" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "photo" BYTEA,
    "status" "ExcuseStatus" NOT NULL DEFAULT 'pending',
    "reply" TEXT,
    "sentById" TEXT,
    "answeredBy" TEXT,
    "answeredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AbsenceExcuse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AbsenceExcuseDay" (
    "studentId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "excuseId" TEXT NOT NULL,

    CONSTRAINT "AbsenceExcuseDay_pkey" PRIMARY KEY ("studentId","date")
);

-- CreateIndex
CREATE INDEX "AbsenceExcuse_studentId_idx" ON "AbsenceExcuse"("studentId");

-- CreateIndex
CREATE INDEX "AbsenceExcuse_status_idx" ON "AbsenceExcuse"("status");

-- CreateIndex
CREATE INDEX "AbsenceExcuseDay_excuseId_idx" ON "AbsenceExcuseDay"("excuseId");

-- AddForeignKey
ALTER TABLE "AbsenceExcuse" ADD CONSTRAINT "AbsenceExcuse_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AbsenceExcuse" ADD CONSTRAINT "AbsenceExcuse_sentById_fkey" FOREIGN KEY ("sentById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AbsenceExcuseDay" ADD CONSTRAINT "AbsenceExcuseDay_excuseId_fkey" FOREIGN KEY ("excuseId") REFERENCES "AbsenceExcuse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

