import type { ExamPart } from "./types";

/** Files dropped on the briefcase, on their way to the page that adds them.
 *  They live in memory: both pages belong to the same visit. */
let waiting: File[] = [];

export const handOver = (files: File[]) => {
  waiting = files;
};
export function takeOver(): File[] {
  const files = waiting;
  waiting = [];
  return files;
}

/** What was chosen for an exam before it was saved. A photo of a sheet is
 *  straightened; a picture is left as it is. */
export type ExamFile = {
  id: string;
  part: ExamPart;
  kind: "pdf" | "image" | "photo";
  blob: Blob;
  /** Empty for a photo just taken. */
  name: string;
};
let waitingExam: { examId: string; files: ExamFile[] } | null = null;

export const handOverExam = (examId: string, files: ExamFile[]) => {
  waitingExam = { examId, files };
};
export function takeOverExam(examId: string): ExamFile[] {
  if (waitingExam?.examId !== examId) return [];
  const { files } = waitingExam;
  waitingExam = null;
  return files;
}
