/** Requests over 4.5 MB never reach the server on Vercel. */
export const MAX_FILE_BYTES = 4 * 1024 * 1024;
/** One page, already made lighter by the device that sends it. */
export const MAX_PAGE_BYTES = 1024 * 1024;
export const MAX_PAGES = 80;
/** Of an exam: paper, correction and marking scheme together. */
export const MAX_EXAM_PAGES = 40;
/** With fewer grades, the average of the class would give away those of others. */
export const MIN_FOR_AVERAGE = 5;
/** What one teacher may keep. */
export const MAX_TEACHER_BYTES = 50 * 1024 * 1024;
/** What all the courses and exams may take together, trash included. During the test they
 *  are in the database, which holds 1 GB: once it is full, nothing can be saved
 *  any more in the whole app. To raise with a separate storage. */
export const MAX_TOTAL_BYTES = 300 * 1024 * 1024;

export const OFFICE_EXTENSIONS = ["doc", "docx", "ppt", "pptx"];

export type CourseError =
  | "file_type"
  | "file_size"
  | "file_quota"
  | "storage_full"
  | "too_many_pages"
  | "unreadable"
  | "locked_pdf"
  | "offline"
  | "failed";

/** A page number that exists, whatever was asked for. */
export const pageWithin = (page: number, pages: number) =>
  Math.min(Math.max(1, Math.trunc(page) || 1), Math.max(1, pages));

/** One lesson of the timetable, on one day. */
export type Slot = {
  classId: string;
  subjectId: string;
  /** YYYY-MM-DD */
  date: string;
  startTime: string;
  /** Of a lesson of several periods: a course chosen for any of them counts. */
  endTime?: string;
};
type Pick = Slot & { courseId: string };
type Progress = { pages: number; lastPage: number; finished?: boolean | null };

const at = (s: Slot) => `${s.date} ${s.startTime}`;

/**
 * The course for a lesson: the one chosen for it or, when nothing was, the one
 * of the lesson before if the class has not reached its last page.
 */
export function courseForSlot(
  slot: Slot,
  picks: Pick[],
  progress: (courseId: string, classId: string) => Progress | null
): string | null {
  const same = picks.filter(
    (p) => p.classId === slot.classId && p.subjectId === slot.subjectId
  );
  const own = same
    .filter(
      (p) =>
        p.date === slot.date &&
        (p.startTime === slot.startTime ||
          (!!slot.endTime &&
            slot.startTime < p.startTime &&
            p.startTime < slot.endTime))
    )
    .sort((a, b) => at(a).localeCompare(at(b)))[0];
  if (own) return own.courseId;
  const before = same
    .filter((p) => at(p) < at(slot))
    .sort((a, b) => at(b).localeCompare(at(a)))[0];
  if (!before) return null;
  const read = progress(before.courseId, slot.classId);
  return read && !(read.finished ?? read.lastPage >= read.pages)
    ? before.courseId
    : null;
}
