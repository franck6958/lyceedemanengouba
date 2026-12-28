"use client";

import { useEffect } from "react";
import { openedExam } from "@/app/[locale]/(dashboard)/briefcase/exams/actions";

/** Tells the teacher that this family has opened the exam. From the browser: a
 *  page prepared in advance is not a page that was read. */
export function NoteReading({ examId, studentId }: { examId: string; studentId: string }) {
  useEffect(() => {
    openedExam(examId, studentId).catch(() => {});
  }, [examId, studentId]);
  return null;
}
