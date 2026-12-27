-- AlterEnum
ALTER TYPE "NotificationEvent" ADD VALUE 'seal_update';

-- CreateTable
CREATE TABLE "UserSignature" (
    "userId" TEXT NOT NULL,
    "kind" "StampKind" NOT NULL,
    "data" BYTEA NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserSignature_pkey" PRIMARY KEY ("userId","kind")
);

-- CreateTable
CREATE TABLE "SealGrant" (
    "userId" TEXT NOT NULL,
    "grantedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SealGrant_pkey" PRIMARY KEY ("userId")
);

-- AddForeignKey
ALTER TABLE "UserSignature" ADD CONSTRAINT "UserSignature_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SealGrant" ADD CONSTRAINT "SealGrant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
