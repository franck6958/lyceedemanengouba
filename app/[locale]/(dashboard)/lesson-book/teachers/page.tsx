import { ArrowLeft, BookX, ChevronLeft, ChevronRight } from "lucide-react";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { BookFilters } from "@/components/lesson-book/filters";
import { SessionList } from "@/components/lesson-book/session-list";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Link, redirect } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { filtersOf, hrefOf } from "@/lib/lesson-book/page";
import {
  getFilterOptions,
  getTeacherBook,
  getTeacherBooks,
} from "@/lib/lesson-book/queries";

const SIZE = 30;

/** Where an inspector starts: every teacher, then the whole book of one. */
export default async function TeachersPage({
  searchParams,
}: PageProps<"/[locale]/lesson-book/teachers">) {
  const profile = await requireRole("inspecteur");
  const [query, t, tCommon, locale, format] = await Promise.all([
    searchParams,
    getTranslations("lessonBook"),
    getTranslations("common"),
    getLocale(),
    getFormatter(),
  ]);
  const { classId, subjectId, staffId } = filtersOf(query);
  const filters = { classId, subjectId };
  const [books, options] = await Promise.all([
    getTeacherBooks(profile, locale, { ...filters, staffId }),
    getFilterOptions(profile, locale),
  ]);
  const link = (teacher?: string, page = 1) => {
    const next = new URLSearchParams();
    if (classId) next.set("class", classId);
    if (subjectId) next.set("subject", subjectId);
    if (teacher) next.set("teacher", teacher);
    if (page > 1) next.set("page", String(page));
    return `/lesson-book/teachers?${next}`;
  };
  const only = staffId ? books.find((b) => b.id === staffId) : undefined;
  // This teacher has nothing in the class or subject just chosen.
  if (staffId && !only) return redirect({ href: link(), locale });

  const bar = (
    <BookFilters
      key={staffId}
      classes={options.classes}
      subjects={options.subjects}
      pairs={options.pairs}
      teachers={books.map((b) => ({ id: b.id, name: b.name }))}
    />
  );
  const late = (count: number) =>
    count > 0 && (
      <Badge variant="destructive" className="tabular-nums">
        {t("teachers.late", { count })}
      </Badge>
    );

  if (only) {
    const asked = Number(query.page);
    const pages = Math.max(1, Math.ceil((only.signed + only.visaed) / SIZE));
    const page = Number.isInteger(asked)
      ? Math.min(Math.max(asked, 1), pages)
      : 1;
    const { total, rows } = await getTeacherBook(
      profile,
      locale,
      only.id,
      filters,
      page,
      SIZE
    );
    return (
      <>
        {bar}
        <div className="flex flex-wrap items-center gap-3">
          <Button asChild variant="ghost" size="icon" className="size-11">
            <Link href={link()} aria-label={t("back")}>
              <ArrowLeft />
            </Link>
          </Button>
          <div className="min-w-0">
            <h2 className="text-lg font-bold wrap-anywhere">{only.name}</h2>
            <p className="text-muted-foreground wrap-anywhere">
              {only.teaches.join(" · ")}
            </p>
          </div>
          {late(only.late)}
        </div>
        {rows.length === 0 ? (
          <EmptyState
            icon={BookX}
            title={t("teachers.emptyTitle")}
            text={t("teachers.empty")}
          />
        ) : (
          <>
            <SessionList rows={rows} hrefs={rows.map(hrefOf)} showDate />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-muted-foreground tabular-nums">
                {tCommon("range", {
                  from: (page - 1) * SIZE + 1,
                  to: (page - 1) * SIZE + rows.length,
                  total,
                })}
              </p>
              {pages > 1 && (
                <nav aria-label={tCommon("pages")} className="flex gap-2">
                  {page > 1 && (
                    <Button asChild variant="outline">
                      <Link href={link(only.id, page - 1)}>
                        <ChevronLeft />
                        {tCommon("previous")}
                      </Link>
                    </Button>
                  )}
                  {page < pages && (
                    <Button asChild variant="outline">
                      <Link href={link(only.id, page + 1)}>
                        {tCommon("next")}
                        <ChevronRight />
                      </Link>
                    </Button>
                  )}
                </nav>
              )}
            </div>
          </>
        )}
      </>
    );
  }

  return (
    <>
      {bar}
      {books.length === 0 ? (
        <EmptyState
          icon={BookX}
          title={t("noPairsTitle")}
          text={t("noPairs")}
        />
      ) : (
        <Table className="table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead className="max-md:rounded-l-[0.875rem]">
                {t("teacher")}
              </TableHead>
              <TableHead className="max-md:hidden">
                {t("teachers.teaches")}
              </TableHead>
              <TableHead className="w-40 max-md:w-28 max-md:rounded-r-[0.875rem]">
                {t("teachers.sessions")}
              </TableHead>
              <TableHead className="w-36 max-md:hidden">
                {t("teachers.last")}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {books.map((b) => (
              <TableRow key={b.id} className="relative">
                <TableCell className="whitespace-normal">
                  <Link
                    href={link(b.id)}
                    className="font-bold wrap-anywhere outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50"
                  >
                    {b.name}
                  </Link>
                  <span className="block text-xs wrap-anywhere text-muted-foreground md:hidden">
                    {b.teaches.join(" · ")}
                  </span>
                </TableCell>
                <TableCell className="whitespace-normal max-md:hidden">
                  {b.teaches.map((line) => (
                    <span key={line} className="block wrap-anywhere">
                      {line}
                    </span>
                  ))}
                </TableCell>
                <TableCell className="whitespace-normal">
                  <span className="block font-semibold tabular-nums">
                    {t("teachers.signed", { count: b.signed + b.visaed })}
                  </span>
                  <span className="block text-xs text-muted-foreground tabular-nums">
                    {t("teachers.visaed", { count: b.visaed })}
                  </span>
                  {late(b.late)}
                </TableCell>
                <TableCell className="max-md:hidden">
                  {b.lastDate
                    ? format.dateTime(new Date(b.lastDate), {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        timeZone: "UTC",
                      })
                    : "—"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </>
  );
}
