-- AlterTable
ALTER TABLE "Announcement" ADD COLUMN "alertedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN "editedAt" TIMESTAMP(3);

-- Published announcements must not ring again.
UPDATE "Announcement" SET "alertedAt" = "createdAt";
