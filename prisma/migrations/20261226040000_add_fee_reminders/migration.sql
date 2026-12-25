-- AlterTable
ALTER TABLE "Establishment" ADD COLUMN     "feeReminderBefore" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "feeReminderCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "feeReminderEvery" INTEGER,
ADD COLUMN     "feeReminderRunOn" DATE;

