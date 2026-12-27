-- CreateEnum
CREATE TYPE "FeeAdjustmentKind" AS ENUM ('discount', 'exemption');

-- CreateEnum
CREATE TYPE "ExpenseStatus" AS ENUM ('pending', 'validated', 'refused');

-- CreateEnum
CREATE TYPE "CancellationStatus" AS ENUM ('pending', 'accepted', 'refused');

-- AlterEnum
ALTER TYPE "UserRole" ADD VALUE 'intendant';

-- DropForeignKey
ALTER TABLE "AuditLog" DROP CONSTRAINT "AuditLog_establishmentId_fkey";

-- DropForeignKey
ALTER TABLE "Payment" DROP CONSTRAINT "Payment_studentId_fkey";

-- DropForeignKey
ALTER TABLE "Payment" DROP CONSTRAINT "Payment_schoolYearId_fkey";

-- DropIndex
DROP INDEX "Payment_receiptNumber_key";

-- AlterTable
ALTER TABLE "Establishment" ADD COLUMN     "expenseThreshold" INTEGER;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "disabledAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "actorLabel" TEXT;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "cashDay" DATE,
ADD COLUMN     "establishmentId" TEXT,
ADD COLUMN     "recordedByName" TEXT,
ADD COLUMN     "recordedByUserId" TEXT,
ADD COLUMN     "requestKey" TEXT,
ADD COLUMN     "reversesId" TEXT;

-- Payments already there keep everything they had: their school, their day (in
-- Cameroon) and the name of who recorded them are worked out from it.
UPDATE "Payment" p SET
  "establishmentId" = s."establishmentId",
  "cashDay" = (p."paidAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Douala')::date,
  "recordedByName" = (
    SELECT concat_ws(' ', st."lastName", st."firstName") FROM "Staff" st WHERE st."id" = p."recordedById"
  )
FROM "Student" s WHERE s."id" = p."studentId";

ALTER TABLE "Payment" ALTER COLUMN "cashDay" SET NOT NULL,
ALTER COLUMN "establishmentId" SET NOT NULL;

-- Who did it, for the entries already in the log.
UPDATE "AuditLog" a SET "actorLabel" = u."email" || ' (' || u."role"::text || ')'
FROM "User" u WHERE u."id" = a."actorUserId";

-- CreateTable
CREATE TABLE "FeeAdjustment" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "schoolYearId" TEXT NOT NULL,
    "kind" "FeeAdjustmentKind" NOT NULL,
    "amount" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "createdByUserId" TEXT,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawnAt" TIMESTAMP(3),
    "withdrawnByName" TEXT,

    CONSTRAINT "FeeAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Expense" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "schoolYearId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "beneficiary" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "method" TEXT NOT NULL,
    "reference" TEXT,
    "status" "ExpenseStatus" NOT NULL DEFAULT 'pending',
    "cashDay" DATE,
    "requestKey" TEXT,
    "proofId" TEXT,
    "reversesId" TEXT,
    "recordedByUserId" TEXT,
    "recordedByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedByUserId" TEXT,
    "decidedByName" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionNote" TEXT,

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseProof" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExpenseProof_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CancellationRequest" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "paymentId" TEXT,
    "expenseId" TEXT,
    "reason" TEXT NOT NULL,
    "status" "CancellationStatus" NOT NULL DEFAULT 'pending',
    "requestedByUserId" TEXT NOT NULL,
    "requestedByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedByUserId" TEXT,
    "decidedByName" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionNote" TEXT,

    CONSTRAINT "CancellationRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CashClosing" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "expectedCash" INTEGER NOT NULL,
    "countedCash" INTEGER NOT NULL,
    "expectedBank" INTEGER NOT NULL,
    "note" TEXT,
    "closedByUserId" TEXT,
    "closedByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CashClosing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinanceCounter" (
    "establishmentId" TEXT NOT NULL,
    "series" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "last" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "FinanceCounter_pkey" PRIMARY KEY ("establishmentId","series","year")
);

-- CreateIndex
CREATE INDEX "FeeAdjustment_studentId_schoolYearId_idx" ON "FeeAdjustment"("studentId", "schoolYearId");

-- CreateIndex
CREATE UNIQUE INDEX "Expense_requestKey_key" ON "Expense"("requestKey");

-- CreateIndex
CREATE UNIQUE INDEX "Expense_proofId_key" ON "Expense"("proofId");

-- CreateIndex
CREATE UNIQUE INDEX "Expense_reversesId_key" ON "Expense"("reversesId");

-- CreateIndex
CREATE INDEX "Expense_establishmentId_cashDay_idx" ON "Expense"("establishmentId", "cashDay");

-- CreateIndex
CREATE INDEX "Expense_establishmentId_status_idx" ON "Expense"("establishmentId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Expense_establishmentId_number_key" ON "Expense"("establishmentId", "number");

-- CreateIndex
CREATE INDEX "CancellationRequest_establishmentId_status_idx" ON "CancellationRequest"("establishmentId", "status");

-- CreateIndex
CREATE INDEX "CancellationRequest_paymentId_idx" ON "CancellationRequest"("paymentId");

-- CreateIndex
CREATE INDEX "CancellationRequest_expenseId_idx" ON "CancellationRequest"("expenseId");

-- CreateIndex
CREATE UNIQUE INDEX "CashClosing_establishmentId_day_key" ON "CashClosing"("establishmentId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_requestKey_key" ON "Payment"("requestKey");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_reversesId_key" ON "Payment"("reversesId");

-- CreateIndex
CREATE INDEX "Payment_establishmentId_cashDay_idx" ON "Payment"("establishmentId", "cashDay");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_establishmentId_receiptNumber_key" ON "Payment"("establishmentId", "receiptNumber");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "Establishment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "Establishment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_schoolYearId_fkey" FOREIGN KEY ("schoolYearId") REFERENCES "SchoolYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_reversesId_fkey" FOREIGN KEY ("reversesId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeeAdjustment" ADD CONSTRAINT "FeeAdjustment_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "Establishment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeeAdjustment" ADD CONSTRAINT "FeeAdjustment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeeAdjustment" ADD CONSTRAINT "FeeAdjustment_schoolYearId_fkey" FOREIGN KEY ("schoolYearId") REFERENCES "SchoolYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "Establishment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_schoolYearId_fkey" FOREIGN KEY ("schoolYearId") REFERENCES "SchoolYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_proofId_fkey" FOREIGN KEY ("proofId") REFERENCES "ExpenseProof"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_reversesId_fkey" FOREIGN KEY ("reversesId") REFERENCES "Expense"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseProof" ADD CONSTRAINT "ExpenseProof_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "Establishment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CancellationRequest" ADD CONSTRAINT "CancellationRequest_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "Establishment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CancellationRequest" ADD CONSTRAINT "CancellationRequest_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CancellationRequest" ADD CONSTRAINT "CancellationRequest_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "Expense"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashClosing" ADD CONSTRAINT "CashClosing_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "Establishment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinanceCounter" ADD CONSTRAINT "FinanceCounter_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "Establishment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

