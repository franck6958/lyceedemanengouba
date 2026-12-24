-- CreateIndex
CREATE INDEX "Grade_classId_studentId_subjectId_score_idx" ON "Grade"("classId", "studentId", "subjectId", "score");

-- CreateIndex
CREATE INDEX "Payment_studentId_schoolYearId_idx" ON "Payment"("studentId", "schoolYearId");

-- CreateIndex
CREATE INDEX "StudentGuardian_guardianId_idx" ON "StudentGuardian"("guardianId");

-- CreateIndex
CREATE INDEX "Absence_classId_idx" ON "Absence"("classId");

-- CreateIndex
CREATE INDEX "Sanction_studentId_idx" ON "Sanction"("studentId");

-- CreateIndex
CREATE INDEX "Enrollment_classId_idx" ON "Enrollment"("classId");
