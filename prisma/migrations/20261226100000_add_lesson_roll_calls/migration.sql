-- CreateTable
CREATE TABLE "LessonRollCall" (
    "id" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "subjectId" TEXT,
    "teacherId" TEXT,
    "teacherAbsent" BOOLEAN NOT NULL DEFAULT false,
    "takenById" TEXT,
    "takenByRole" "UserRole" NOT NULL,
    "takenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LessonRollCall_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LessonAttendance" (
    "rollCallId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "present" BOOLEAN NOT NULL,
    "late" BOOLEAN NOT NULL DEFAULT false,
    "justified" BOOLEAN NOT NULL DEFAULT false,
    "justification" TEXT,

    CONSTRAINT "LessonAttendance_pkey" PRIMARY KEY ("rollCallId","studentId")
);

-- CreateIndex
CREATE INDEX "LessonRollCall_teacherId_date_idx" ON "LessonRollCall"("teacherId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "LessonRollCall_classId_date_startTime_key" ON "LessonRollCall"("classId", "date", "startTime");

-- CreateIndex
CREATE INDEX "LessonAttendance_studentId_idx" ON "LessonAttendance"("studentId");

-- AddForeignKey
ALTER TABLE "LessonRollCall" ADD CONSTRAINT "LessonRollCall_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonRollCall" ADD CONSTRAINT "LessonRollCall_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonRollCall" ADD CONSTRAINT "LessonRollCall_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonRollCall" ADD CONSTRAINT "LessonRollCall_takenById_fkey" FOREIGN KEY ("takenById") REFERENCES "Staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonAttendance" ADD CONSTRAINT "LessonAttendance_rollCallId_fkey" FOREIGN KEY ("rollCallId") REFERENCES "LessonRollCall"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonAttendance" ADD CONSTRAINT "LessonAttendance_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

