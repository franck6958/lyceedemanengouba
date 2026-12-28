"use client";

import { savePage, waitingPage } from "@/lib/briefcase/device";
import type { ReadingCourse } from "@/lib/briefcase/types";
import { useMounted } from "@/lib/lesson-book/device";
import { CourseReader } from "./course-reader";

/** The teacher's own reading: the page reached is noted, class by class. */
export function TeacherReader({
  user,
  course,
  classId,
}: {
  user: string;
  course: ReadingCourse;
  classId: string | null;
}) {
  // What this device noted without network only exists in the browser.
  const mounted = useMounted();
  if (!mounted) return <div className="h-dvh bg-background" />;
  const klass = course.classes.find((c) => c.id === classId) ?? null;
  const start =
    waitingPage(user, course.id, klass?.id ?? null) ??
    klass?.lastPage ??
    course.lastPage;
  return (
    <CourseReader
      title={course.title}
      detail={[klass?.name, course.subject].filter(Boolean).join(" · ")}
      pages={course.pages}
      file={
        course.fileName
          ? { href: `/api/briefcase/courses/${course.id}/file`, name: course.fileName }
          : null
      }
      note={course.note}
      start={start}
      onReach={(page) =>
        void savePage(user, { courseId: course.id, classId: klass?.id ?? null, page })
      }
      back="/briefcase"
    />
  );
}
