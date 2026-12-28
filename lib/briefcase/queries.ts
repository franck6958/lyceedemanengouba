import "server-only";
import type { SessionProfile } from "@/lib/auth/session";
import { getUpcomingHolidays } from "@/lib/holidays";
import { localName } from "@/lib/names";
import { prisma } from "@/lib/prisma";
import { getPortalStudents } from "@/lib/portal";
import { nextLessonDay } from "@/lib/timetable";
import type { CourseValues } from "@/lib/validation/briefcase";
import { courseForSlot, pageWithin, type Slot } from "./rules";
import { ownsBriefcase, usedBytes } from "./service";
import type {
  CourseCard,
  FilingOptions,
  NextLesson,
  ReadingCourse,
  SharedCourse,
} from "./types";

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** The teacher's courses, latest first. */
export async function getCourses(
  staffId: string,
  locale: string
): Promise<CourseCard[]> {
  const courses = await prisma.course.findMany({
    where: { staffId, ready: true },
    select: {
      id: true,
      title: true,
      kind: true,
      shared: true,
      reuse: true,
      size: true,
      lastPage: true,
      subjectId: true,
      syllabusLessonId: true,
      updatedAt: true,
      schoolYear: { select: { isCurrent: true } },
      subject: { select: { nameFr: true, nameEn: true } },
      classes: {
        select: {
          lastPage: true,
          finished: true,
          class: { select: { id: true, name: true } },
        },
        orderBy: { class: { name: "asc" } },
      },
      _count: { select: { pages: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  return courses.map((c) => ({
    id: c.id,
    title: c.title,
    kind: c.kind,
    shared: c.shared,
    size: c.size,
    pages: c._count.pages,
    lastPage: c.lastPage,
    subjectId: c.subjectId,
    subject: c.subject && localName(c.subject, locale),
    version: c.updatedAt.toISOString(),
    /** Only for the year it was added in, and that year is over. */
    past: !c.reuse && !c.schoolYear?.isCurrent,
    syllabusLessonId: c.syllabusLessonId,
    classes: c.classes.map((k) => ({
      ...k.class,
      lastPage: k.lastPage,
      finished: k.finished,
    })),
  }));
}

/** Finds the course of each lesson up to a day, with the page to open. */
export async function courseFinder(
  staffId: string,
  until: string,
  courses: CourseCard[]
) {
  const picks = (
    await prisma.coursePick.findMany({
      where: { staffId, date: { lte: new Date(until) } },
      orderBy: { date: "desc" },
      take: 500,
    })
  ).map((p) => ({ ...p, date: iso(p.date) }));
  const byId = new Map(courses.map((c) => [c.id, c]));
  return (slot: Slot) => {
    const id = courseForSlot(slot, picks, (courseId, classId) => {
      const course = byId.get(courseId);
      const klass = course?.classes.find((c) => c.id === classId);
      return course && klass
        ? { pages: course.pages, lastPage: klass.lastPage, finished: klass.finished }
        : null;
    });
    const course = id ? byId.get(id) : undefined;
    if (!course) return null;
    return {
      id: course.id,
      title: course.title,
      pages: course.pages,
      page: pageWithin(
        course.classes.find((c) => c.id === slot.classId)?.lastPage ?? 1,
        course.pages
      ),
      syllabusLessonId: course.syllabusLessonId,
    };
  };
}

/** The lessons of today or of the next school day, each with its course. */
export async function getNextLessons(
  profile: SessionProfile & { staffId: string },
  locale: string,
  courses: CourseCard[]
): Promise<{ date: string; inDays: number; lessons: NextLesson[] } | null> {
  const [lessons, holidays] = await Promise.all([
    prisma.lesson.findMany({
      where: {
        staffId: profile.staffId,
        class: { schoolYear: { isCurrent: true } },
      },
      include: { subject: true, class: { select: { name: true } } },
      orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
    }),
    getUpcomingHolidays(profile.establishmentId),
  ]);
  const day = nextLessonDay(
    lessons.map((l) => ({
      id: l.id,
      dayOfWeek: l.dayOfWeek,
      startTime: l.startTime,
      endTime: l.endTime,
      subject: localName(l.subject, locale),
      teacher: null,
      room: l.room,
      classId: l.classId,
      className: l.class.name,
      subjectId: l.subjectId,
    })),
    new Date(),
    holidays
  );
  if (!day) return null;
  const date = iso(day.date);
  const courseOf = await courseFinder(profile.staffId, date, courses);

  return {
    date,
    inDays: day.inDays,
    lessons: day.lessons.map((l) => ({
      id: l.id,
      date,
      startTime: l.startTime,
      endTime: l.endTime,
      room: l.room,
      classId: l.classId,
      className: l.className,
      subjectId: l.subjectId,
      subject: l.subject,
      course: courseOf({
        classId: l.classId,
        subjectId: l.subjectId,
        date,
        startTime: l.startTime,
      }),
    })),
  };
}

/** What a course can be put under: the teacher's subjects, their classes and
 *  the lessons of the programme. `course` keeps what it already had. */
export async function getFilingOptions(
  staffId: string,
  locale: string,
  course?: { subjectId: string | null; subject: string | null; classes: { id: string; name: string }[] }
): Promise<FilingOptions> {
  const assignments = await prisma.staffAssignment.findMany({
    where: { staffId, class: { schoolYear: { isCurrent: true } } },
    select: {
      subject: { select: { id: true, nameFr: true, nameEn: true } },
      class: { select: { id: true, name: true, level: true } },
    },
    orderBy: [{ class: { name: "asc" } }],
  });
  const subjects = new Map<string, FilingOptions["subjects"][number]>();
  for (const a of assignments) {
    const known = subjects.get(a.subject.id) ?? {
      id: a.subject.id,
      name: localName(a.subject, locale),
      classes: [],
      lessons: [],
    };
    known.classes.push(a.class);
    subjects.set(a.subject.id, known);
  }
  if (course?.subjectId && !subjects.has(course.subjectId)) {
    subjects.set(course.subjectId, {
      id: course.subjectId,
      name: course.subject ?? "—",
      classes: [],
      lessons: [],
    });
  }
  if (course?.subjectId) {
    const own = subjects.get(course.subjectId)!;
    for (const c of course.classes) {
      if (!own.classes.some((k) => k.id === c.id)) {
        own.classes.push({ ...c, level: "" });
      }
    }
  }
  const lessons = await prisma.syllabusLesson.findMany({
    where: {
      module: {
        syllabus: {
          subjectId: { in: [...subjects.keys()] },
          schoolYear: { isCurrent: true },
        },
      },
    },
    select: {
      id: true,
      number: true,
      title: true,
      module: { select: { syllabus: { select: { subjectId: true, level: true } } } },
    },
    orderBy: { number: "asc" },
  });
  for (const l of lessons) {
    const { subjectId, level } = l.module.syllabus;
    subjects
      .get(subjectId)
      ?.lessons.push({ id: l.id, title: `${l.number} · ${l.title}`, level });
  }
  return {
    subjects: [...subjects.values()].sort((a, b) => a.name.localeCompare(b.name)),
    usedBytes: await usedBytes(staffId),
  };
}

/** The filing of a course, to change it. */
export async function getCourseForEditing(staffId: string, id: string, locale: string) {
  const c = await prisma.course.findFirst({
    where: { id, staffId, ready: true },
    select: {
      title: true,
      kind: true,
      size: true,
      subjectId: true,
      syllabusLessonId: true,
      shared: true,
      reuse: true,
      note: true,
      fileName: true,
      subject: { select: { nameFr: true, nameEn: true } },
      classes: { select: { class: { select: { id: true, name: true } } } },
      _count: { select: { pages: true } },
    },
  });
  if (!c) return null;
  const values: CourseValues = {
    title: c.title,
    subjectId: c.subjectId,
    classIds: c.classes.map((k) => k.class.id),
    syllabusLessonId: c.syllabusLessonId,
    shared: c.shared,
    reuse: c.reuse,
    note: c.note ?? "",
  };
  return {
    kind: c.kind,
    size: c.size,
    pages: c._count.pages,
    values,
    options: await getFilingOptions(staffId, locale, {
      subjectId: c.subjectId,
      subject: c.subject && localName(c.subject, locale),
      classes: c.classes.map((k) => k.class),
    }),
  };
}

/** Who may open a course: its teacher and, once shared, the pupils of its
 *  classes and their parents. */
export async function readerScope(profile: SessionProfile) {
  if (ownsBriefcase(profile)) {
    return {
      staffId: profile.staffId,
      establishmentId: profile.establishmentId,
      ready: true,
    };
  }
  if (profile.role !== "eleve" && profile.role !== "parent") return null;
  const classIds = (await getPortalStudents(profile)).flatMap((s) =>
    s.classId ? [s.classId] : []
  );
  return {
    establishmentId: profile.establishmentId,
    ready: true,
    shared: true,
    classes: { some: { classId: { in: classIds } } },
  };
}

/** A course to read; null when it is not for this person. */
export async function getReadingCourse(
  profile: SessionProfile,
  id: string,
  locale: string
): Promise<ReadingCourse | null> {
  const scope = await readerScope(profile);
  if (!scope) return null;
  const c = await prisma.course.findFirst({
    where: { id, ...scope },
    select: {
      id: true,
      title: true,
      kind: true,
      note: true,
      fileName: true,
      size: true,
      lastPage: true,
      updatedAt: true,
      subject: { select: { nameFr: true, nameEn: true } },
      staff: { select: { firstName: true, lastName: true } },
      classes: {
        select: { lastPage: true, class: { select: { id: true, name: true } } },
        orderBy: { class: { name: "asc" } },
      },
      pages: {
        select: { id: true, width: true, height: true },
        orderBy: { position: "asc" },
      },
    },
  });
  if (!c) return null;
  const own = ownsBriefcase(profile);
  return {
    id: c.id,
    title: c.title,
    kind: c.kind,
    version: c.updatedAt.toISOString(),
    subject: c.subject && localName(c.subject, locale),
    teacher: `${c.staff.lastName} ${c.staff.firstName}`,
    // Never for the pupils: it is the teacher's own.
    note: own ? c.note : null,
    lastPage: own ? c.lastPage : 1,
    classes: own ? c.classes.map((k) => ({ ...k.class, lastPage: k.lastPage })) : [],
    fileName: c.fileName,
    size: c.size,
    pages: c.pages.map((p) => ({
      src: `/api/briefcase/pages/${p.id}`,
      width: p.width,
      height: p.height,
    })),
  };
}

/** What the teachers of a class share with its pupils, latest first. */
export async function getSharedCourses(
  classId: string,
  locale: string
): Promise<SharedCourse[]> {
  const courses = await prisma.course.findMany({
    where: { ready: true, shared: true, classes: { some: { classId } } },
    select: {
      id: true,
      title: true,
      kind: true,
      createdAt: true,
      subject: { select: { nameFr: true, nameEn: true } },
      staff: { select: { firstName: true, lastName: true } },
      _count: { select: { pages: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 200,
  });
  return courses.map((c) => ({
    id: c.id,
    title: c.title,
    kind: c.kind,
    pages: c._count.pages,
    subject: c.subject && localName(c.subject, locale),
    teacher: `${c.staff.lastName} ${c.staff.firstName}`,
  }));
}
