import { getLocale, getTranslations } from "next-intl/server";
import { schoolToday } from "@/lib/attendance";
import { requireRole } from "@/lib/auth/session";
import {
  getLessonEntries,
  getTeachingPairs,
  LESSON_BOOK_ROLES,
} from "@/lib/lesson-book";
import { prisma } from "@/lib/prisma";
import { LessonBook } from "./lesson-book";

const DAY = 86_400_000;
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);

/** What was taught, week by week. Teachers write; the direction reads. */
export default async function LessonBookPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string; class?: string }>;
}) {
  const profile = await requireRole(...LESSON_BOOK_ROLES);
  const [{ week, class: classId }, t, locale] = await Promise.all([
    searchParams,
    getTranslations("lessonBook"),
    getLocale(),
  ]);
  const today = schoolToday();
  const asked =
    week && /^20\d\d-\d\d-\d\d$/.test(week) && !isNaN(Date.parse(week))
      ? week
      : today;
  const time = Date.parse(asked);
  const monday = time - ((new Date(time).getUTCDay() + 6) % 7) * DAY;
  const from = iso(monday);
  const to = iso(monday + 6 * DAY);
  const isTeacher = profile.role === "enseignant";

  const [entries, pairs, classes] = await Promise.all([
    getLessonEntries(profile, locale, from, to, classId),
    isTeacher && profile.staffId
      ? getTeachingPairs(profile.staffId, locale)
      : [],
    prisma.class.findMany({
      where: {
        establishmentId: profile.establishmentId,
        schoolYear: { isCurrent: true },
        ...(isTeacher
          ? { staffAssignments: { some: { staffId: profile.staffId ?? "" } } }
          : {}),
      },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-2xl border bg-grad-soft p-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {t("title")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t(isTeacher ? "subtitleTeacher" : "subtitleStaff")}
        </p>
      </section>
      <LessonBook
        entries={entries}
        pairs={pairs}
        classes={classes}
        classId={classId ?? null}
        today={today}
        from={from}
        to={to}
        previous={iso(monday - 7 * DAY)}
        next={iso(monday + 7 * DAY)}
        canWrite={isTeacher}
      />
    </div>
  );
}
