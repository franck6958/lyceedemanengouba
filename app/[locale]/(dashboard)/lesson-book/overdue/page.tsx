import { CircleCheck } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { BookFilters } from "@/components/lesson-book/filters";
import { SessionList } from "@/components/lesson-book/session-list";
import { requireRole } from "@/lib/auth/session";
import { filtersOf, hrefOf } from "@/lib/lesson-book/page";
import { getFilterOptions, getLateSessions } from "@/lib/lesson-book/queries";
import { LESSON_BOOK_ROLES } from "@/lib/lesson-book/rules";
import type { SessionRow } from "@/lib/lesson-book/types";

/** Longer lists are cut, and say so. */
const SHOWN = 100;

export default async function OverduePage({
  searchParams,
}: PageProps<"/[locale]/lesson-book/overdue">) {
  const profile = await requireRole(...LESSON_BOOK_ROLES);
  const [query, t, locale] = await Promise.all([
    searchParams,
    getTranslations("lessonBook"),
    getLocale(),
  ]);
  const teacher = profile.role === "enseignant";
  const [{ late, waiting }, options] = await Promise.all([
    getLateSessions(profile, locale, filtersOf(query)),
    getFilterOptions(profile, locale),
  ]);
  const list = (rows: SessionRow[], title: string) => (
    <section className="flex flex-col gap-3">
      <h2 className="text-base font-bold">
        {title} ({rows.length})
      </h2>
      {rows.length === 0 ? (
        <p className="text-muted-foreground">{t("nothing")}</p>
      ) : (
        <SessionList
          rows={rows.slice(0, SHOWN)}
          hrefs={rows
            .slice(0, SHOWN)
            // Someone else's draft is theirs until it is signed.
            .map((r) => (r.own || (r.noteId && r.state !== "late") ? hrefOf(r) : null))}
          showDate
          showTeacher={!teacher || rows.some((r) => !r.own)}
        />
      )}
      {rows.length > SHOWN && (
        <p className="text-muted-foreground">
          {t("cut", { shown: SHOWN, count: rows.length })}
        </p>
      )}
    </section>
  );
  return (
    <>
      <BookFilters
        classes={options.classes}
        subjects={options.subjects}
        pairs={options.pairs}
        teachers={teacher ? undefined : options.teachers}
        sequences={options.sequences}
      />
      {late.length + waiting.length === 0 ? (
        <EmptyState
          icon={CircleCheck}
          title={t("allDoneTitle")}
          text={t("allDone")}
        />
      ) : (
        <>
          {list(late, t("lateTitle"))}
          {list(waiting, t("waitingVisa"))}
        </>
      )}
    </>
  );
}
