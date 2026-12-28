import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { CalendarX } from "lucide-react";
import { ClassRoom } from "@/components/briefcase/class/room";
import { ScreenFrame } from "@/components/briefcase/ui";
import { EmptyState } from "@/components/empty-state";
import { requireRole } from "@/lib/auth/session";
import { getClassLesson } from "@/lib/briefcase/classes";
import { getReadingCourse } from "@/lib/briefcase/queries";
import { ownsBriefcase } from "@/lib/briefcase/service";
import { isDay } from "@/lib/lesson-book/page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("classroom");
  return { title: t("title") };
}

/** A lesson to give now: its course, its roll call and its lesson book. */
export default async function ClassPage({
  searchParams,
}: PageProps<"/[locale]/briefcase/class">) {
  const profile = await requireRole("enseignant");
  const [query, t, locale] = await Promise.all([
    searchParams,
    getTranslations("classroom"),
    getLocale(),
  ]);
  const { class: classId, date, start } = query;
  const preparedAt = new Date().toISOString();
  const lesson =
    ownsBriefcase(profile) &&
    typeof classId === "string" &&
    isDay(date) &&
    typeof start === "string"
      ? await getClassLesson(profile, locale, { classId, date, start })
      : null;
  if (!lesson) {
    return (
      <ScreenFrame title={t("title")} back="/briefcase">
        <EmptyState icon={CalendarX} title={t("noLessonTitle")} text={t("noLesson")} />
      </ScreenFrame>
    );
  }
  const reading =
    lesson.course && (await getReadingCourse(profile, lesson.course.id, locale));
  return (
    <ClassRoom
      key={lesson.key}
      user={profile.id}
      lesson={lesson}
      preparedAt={preparedAt}
      reading={reading}
    />
  );
}
