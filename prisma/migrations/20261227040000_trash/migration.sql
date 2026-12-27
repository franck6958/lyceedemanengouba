-- CreateEnum
CREATE TYPE "TrashKind" AS ENUM ('student', 'user', 'announcement');

-- CreateTable
CREATE TABLE "TrashItem" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "kind" "TrashKind" NOT NULL,
    "entityId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "detail" TEXT,
    "role" "UserRole",
    "keep" BOOLEAN NOT NULL DEFAULT false,
    "deletedById" TEXT,
    "deletedByName" TEXT NOT NULL,
    "deletedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrashItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrashRow" (
    "id" BIGSERIAL NOT NULL,
    "itemId" TEXT NOT NULL,
    "table" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "column" TEXT NOT NULL DEFAULT '',
    "data" JSONB NOT NULL,

    CONSTRAINT "TrashRow_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TrashItem_establishmentId_deletedAt_idx" ON "TrashItem"("establishmentId", "deletedAt");

-- CreateIndex
CREATE INDEX "TrashRow_table_key_idx" ON "TrashRow"("table", "key");

-- CreateIndex
CREATE UNIQUE INDEX "TrashRow_itemId_table_key_column_key" ON "TrashRow"("itemId", "table", "key", "column");

-- AddForeignKey
ALTER TABLE "TrashItem" ADD CONSTRAINT "TrashItem_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "Establishment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrashItem" ADD CONSTRAINT "TrashItem_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrashRow" ADD CONSTRAINT "TrashRow_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "TrashItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
