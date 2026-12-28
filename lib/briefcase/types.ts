import type { CourseKind } from "@/lib/generated/prisma/client";

export type { CourseKind };

export type CourseCard = {
  id: string;
  title: string;
  kind: CourseKind;
  shared: boolean;
  size: number;
  /** 0 for a Word or PowerPoint file. */
  pages: number;
  lastPage: number;
  subjectId: string | null;
  subject: string | null;
  /** Changes with the content. */
  version: string;
  past: boolean;
  classes: { id: string; name: string; lastPage: number }[];
};

export type NextLesson = {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  room: string | null;
  classId: string;
  className: string;
  subjectId: string;
  subject: string;
  course: { id: string; title: string; pages: number; page: number } | null;
};

export type FilingOptions = {
  subjects: {
    id: string;
    name: string;
    classes: { id: string; name: string; level: string }[];
    lessons: { id: string; title: string; level: string }[];
  }[];
  usedBytes: number;
};

export type ReadingCourse = {
  id: string;
  title: string;
  kind: CourseKind;
  version: string;
  subject: string | null;
  teacher: string;
  note: string | null;
  lastPage: number;
  classes: { id: string; name: string; lastPage: number }[];
  fileName: string | null;
  size: number;
  pages: { src: string; width: number; height: number }[];
};

export type SharedCourse = {
  id: string;
  title: string;
  kind: CourseKind;
  pages: number;
  subject: string | null;
  teacher: string;
};
