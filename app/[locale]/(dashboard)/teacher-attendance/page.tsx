import { ChevronLeft, ChevronRight, Power } from "lucide-react";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { Notice } from "@/components/lesson-book/ui";
import { Button } from "@/components/ui/button";
import { Link, redirect } from "@/i18n/navigation";
import { schoolToday } from "@/lib/attendance";
import { requireRole } from "@/lib/auth/session";
import { dayOf } from "@/lib/lesson-book/page";
import { addDays } from "@/lib/lesson-book/rules";
import { getSettings } from "@/lib/teacher-attendance/planned";
import { getBoard } from "@/lib/teacher-attendance/queries";
import { DECIDERS, FOLLOWERS } from "@/lib/teacher-attendance/rules";
import { Board } from "./board";

/** The day. Teachers start on their own page. */
export default async function BoardPage({
  searchParams,
}: PageProps<"/[locale]/teacher-attendance">) {
  const profile = await requireRole(...FOLLOWERS, "enseignant");
  const locale = await getLocale();
  if (!FOLLOWERS.includes(profile.role)) {
    return redirect({ href: "/teacher-attendance/mine", locale });
  }
  const date = dayOf((await searchParams).date);
  const [t, format, settings, board] = await Promise.all([
    getTranslations("teacherAttendance"),
    getFormatter(),
    getSettings(profile.establishmentId),
    getBoard(profile, date, locale),
  ]);
  const today = schoolToday();
  const decides = DECIDERS.includes(profile.role);

  if (settings.mode === "off" && board.rows.every((r) => !r.sessionId)) {
    return (
      <EmptyState icon={Power} title={t("offTitle")} text={t("offText")}>
        {decides && (
          <Button asChild>
            <Link href="/teacher-attendance/settings">{t("offAction")}</Link>
          </Button>
        )}
      </EmptyState>
    );
  }
  const to = (day: string) =>
    day === today ? "/teacher-attendance" : `/teacher-attendance?date=${day}`;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" size="icon" className="size-11">
          <Link href={to(addDays(date, -1))} aria-label={t("board.previous")}>
            <ChevronLeft />
          </Link>
        </Button>
        <h2 className="flex-1 text-center text-lg font-bold first-letter:uppercase sm:flex-none sm:px-2">
          {format.dateTime(new Date(date), {
            weekday: "long",
            day: "numeric",
            month: "long",
            timeZone: "UTC",
          })}
        </h2>
        <Button asChild variant="outline" size="icon" className="size-11">
          <Link href={to(addDays(date, 1))} aria-label={t("board.nextDay")}>
            <ChevronRight />
          </Link>
        </Button>
        {date !== today && (
          <Button asChild variant="ghost">
            <Link href="/teacher-attendance">{t("board.today")}</Link>
          </Button>
        )}
      </div>
      {settings.mode === "trial" && <Notice>{t("trial")}</Notice>}
      {settings.mode !== "off" && settings.followedIds.length > 0 && (
        <Notice>{t("onlySome", { count: settings.followedIds.length })}</Notice>
      )}
      <Board
        key={date}
        board={board}
        isToday={date === today}
        trial={settings.mode === "trial"}
        decides={decides}
      />
    </>
  );
}
