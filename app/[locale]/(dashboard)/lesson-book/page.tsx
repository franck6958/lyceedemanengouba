import { CalendarOff, ChevronLeft, ChevronRight, Plus, UserX } from "lucide-react";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { SessionList } from "@/components/lesson-book/session-list";
import { Notice } from "@/components/lesson-book/ui";
import { Button } from "@/components/ui/button";
import { Link, redirect } from "@/i18n/navigation";
import { schoolToday } from "@/lib/attendance";
import { requireRole } from "@/lib/auth/session";
import { dayOf, hrefOf } from "@/lib/lesson-book/page";
import { getLateSessions, getSessions } from "@/lib/lesson-book/queries";
import { addDays, LESSON_BOOK_ROLES } from "@/lib/lesson-book/rules";
import { prisma } from "@/lib/prisma";

/** The teacher's day. Each other role starts where its work is. */
export default async function DayPage({
  searchParams,
}: PageProps<"/[locale]/lesson-book">) {
  const profile = await requireRole(...LESSON_BOOK_ROLES);
  const [query, t, locale, format] = await Promise.all([
    searchParams,
    getTranslations("lessonBook"),
    getLocale(),
    getFormatter(),
  ]);
  if (profile.role !== "enseignant") {
    return redirect({
      href:
        profile.role === "censeur"
          ? "/lesson-book/visas"
          : profile.role === "inspecteur"
            ? "/lesson-book/teachers"
            : "/lesson-book/week",
      locale,
    });
  }
  if (!profile.staffId) {
    return (
      <EmptyState icon={UserX} title={t("noRecordTitle")} text={t("noRecord")} />
    );
  }
  const own = { staffId: profile.staffId };
  const date = dayOf(query.date);
  const today = schoolToday();
  const [rows, { late }, returned] = await Promise.all([
    getSessions(profile, locale, { from: date, to: date }, own),
    getLateSessions(profile, locale, own),
    prisma.lessonNote.findMany({
      where: {
        staffId: profile.staffId,
        status: "draft",
        reviews: { some: { decision: "returned" } },
      },
      select: {
        id: true,
        date: true,
        class: { select: { name: true } },
        reviews: { orderBy: { createdAt: "desc" }, take: 1 },
      },
      orderBy: { date: "asc" },
    }),
  ]);
  const label = format.dateTime(new Date(date), {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" size="icon" className="size-11">
          <Link href={`/lesson-book?date=${addDays(date, -1)}`} aria-label={t("previousDay")}>
            <ChevronLeft />
          </Link>
        </Button>
        <h2 className="flex-1 text-center text-lg font-bold first-letter:uppercase sm:flex-none sm:px-2">
          {label}
        </h2>
        <Button asChild variant="outline" size="icon" className="size-11">
          <Link href={`/lesson-book?date=${addDays(date, 1)}`} aria-label={t("nextDay")}>
            <ChevronRight />
          </Link>
        </Button>
        {date !== today && (
          <Button asChild variant="ghost">
            <Link href="/lesson-book">{t("today")}</Link>
          </Button>
        )}
        <Button asChild variant="outline" className="w-full sm:ml-auto sm:w-auto">
          <Link href={`/lesson-book/session/new?date=${date}`}>
            <Plus />
            {t("outside")}
          </Link>
        </Button>
      </div>

      {returned.map((r) => (
        <Notice key={r.id} tone="late">
          <p>
            <strong>
              {t("returnedTitle", {
                class: r.class.name,
                date: format.dateTime(r.date, {
                  day: "numeric",
                  month: "long",
                  timeZone: "UTC",
                }),
              })}
            </strong>{" "}
            {r.reviews[0]?.remark}
          </p>
          <Link
            href={`/lesson-book/session/${r.id}`}
            className="inline-flex min-h-11 items-center font-semibold underline"
          >
            {t("fix")}
          </Link>
        </Notice>
      ))}
      {late.length > 0 && (
        <Notice tone="late">
          <p className="font-semibold">{t("lateCount", { count: late.length })}</p>
          <Link
            href="/lesson-book/overdue"
            className="inline-flex min-h-11 items-center font-semibold underline"
          >
            {t("seeLate")}
          </Link>
        </Notice>
      )}

      {rows.length > 0 ? (
        <SessionList rows={rows} hrefs={rows.map(hrefOf)} />
      ) : (
        <EmptyState
          icon={CalendarOff}
          title={t("emptyDayTitle")}
          text={t("emptyDay")}
        />
      )}
    </>
  );
}
