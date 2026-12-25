-- CreateTable
CREATE TABLE "GateArrival" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "arrivedAt" TIMESTAMP(3) NOT NULL,
    "byCard" BOOLEAN NOT NULL DEFAULT true,
    "recordedById" TEXT,

    CONSTRAINT "GateArrival_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GateArrival_date_arrivedAt_idx" ON "GateArrival"("date", "arrivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "GateArrival_studentId_date_key" ON "GateArrival"("studentId", "date");

-- AddForeignKey
ALTER TABLE "GateArrival" ADD CONSTRAINT "GateArrival_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GateArrival" ADD CONSTRAINT "GateArrival_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
