-- CreateTable
CREATE TABLE "PrincipalStamp" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "onReportCards" BOOLEAN NOT NULL DEFAULT true,
    "onCertificates" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PrincipalStamp_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PrincipalStamp_establishmentId_idx" ON "PrincipalStamp"("establishmentId");

-- AddForeignKey
ALTER TABLE "PrincipalStamp" ADD CONSTRAINT "PrincipalStamp_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "Establishment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
