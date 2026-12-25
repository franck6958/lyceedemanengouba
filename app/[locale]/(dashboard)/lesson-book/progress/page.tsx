import { ArrowLeft, BookX, FileDown } from "lucide-react";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { BookFilters } from "@/components/lesson-book/filters";
import { Meter, Notice, Panel, StateBadge, ToConfirm } from "@/components/lesson-book/ui";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { getActor } from "@/lib/lesson-book/actor";
import { filtersOf } from "@/lib/lesson-book/page";
import { getFilterOptions, getProgress, getSettings } from "@/lib/lesson-book/queries";
import { canExport, hoursOf, LESSON_BOOK_ROLES } from "@/lib/lesson-book/rules";
import { prisma } from "@/lib/prisma";
import { PlanDate } from "./plan-date";

export default async function ProgressPage({
  searchParams,
}: PageProps<"/[locale]/lesson-book/progress">) {
  const profile = await requireRole(...LESSON_BOOK_ROLES);
  const [query, t, locale, format, actor, settings] = await Promise.all([
    searchParams,
    getTranslations("lessonBook"),
    getLocale(),
    getFormatter(),
    getActor(profile),
    getSettings(profile.establishmentId),
  ]);
  const filters = filtersOf(query);
  const [{ lines, detail, threshold }, options] = await Promise.all([
    getProgress(profile, locale, filters),
    getFilterOptions(profile, locale),
  ]);
  const teacher = profile.role === "enseignant";
  const only = detail ? lines[0] : null;
  const day = (date: string | null) =>
    date
      ? format.dateTime(new Date(date), {
          day: "numeric",
          month: "short",
          timeZone: "UTC",
        })
      : "—";
  const percent = (rate: number | null) =>
    rate === null ? "—" : `${Math.round(rate * 100)} %`;
  const unit = settings.periodMinutes ? "periodsOf" : "hoursOf";
  const hours = (minutes: number) =>
    format.number(hoursOf(minutes, settings.periodMinutes));
  const mayPlan =
    !!only &&
    teacher &&
    (actor.leads.includes(only.subjectId) ||
      (await prisma.staffAssignment.count({
        where: {
          staffId: profile.staffId ?? "",
          classId: only.classId,
          subjectId: only.subjectId,
        },
      })) > 0);
  const link = (classId?: string, subjectId?: string) => {
    const next = new URLSearchParams();
    if (classId) next.set("class", classId);
    if (subjectId) next.set("subject", subjectId);
    if (filters.sequence) next.set("sequence", String(filters.sequence));
    return `/lesson-book/progress?${next}`;
  };
  const exportable = canExport(actor, profile.staffId);
  const file = new URLSearchParams();
  if (filters.classId) file.set("class", filters.classId);
  if (filters.subjectId) file.set("subject", filters.subjectId);
  if (filters.staffId) file.set("teacher", filters.staffId);
  if (filters.sequence) file.set("sequence", String(filters.sequence));
  const behind = lines.filter((l) => l.rates.behind >= threshold);

  return (
    <>
      <BookFilters
        classes={options.classes}
        subjects={options.subjects}
        pairs={options.pairs}
        teachers={teacher ? undefined : options.teachers}
        sequences={options.sequences}
      />
      {exportable && (
        <div className="flex flex-wrap items-center gap-3">
          {filters.classId ? (
            <Button asChild variant="outline">
              <a
                href={`/${locale}/lesson-book/export?${file}`}
                target="_blank"
                rel="noopener"
              >
                <FileDown />
                {t("export")}
              </a>
            </Button>
          ) : (
            <p className="text-muted-foreground">{t("exportNeedsClass")}</p>
          )}
        </div>
      )}
      {lines.length === 0 ? (
        <EmptyState
          icon={BookX}
          title={t("noPairsTitle")}
          text={t(teacher ? "noAssignment" : "noPairs")}
        />
      ) : only && detail ? (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <Button asChild variant="ghost" size="icon" className="size-11">
              <Link href={link()} aria-label={t("back")}>
                <ArrowLeft />
              </Link>
            </Button>
            <div className="min-w-0">
              <h2 className="text-xl font-bold">
                {only.className} · {only.subject}
              </h2>
              <p className="text-muted-foreground">{only.teachers.join(", ")}</p>
            </div>
            {detail.syllabus && !detail.syllabus.validated && <ToConfirm />}
          </div>
          {only.rates.behind >= threshold && (
            <Notice tone="late">
              <strong>{t("behind", { count: only.rates.behind })}</strong>
            </Notice>
          )}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Meter
              label={t("rates.hours")}
              rate={only.rates.hours.rate}
              detail={t(`rates.${unit}`, {
                done: hours(only.rates.hours.done),
                due: hours(only.rates.hours.due),
              })}
            />
            <Meter
              label={t("rates.program")}
              rate={only.rates.program.rate}
              detail={t("rates.lessons", only.rates.program as never)}
            />
            <Meter
              label={t("rates.practicals")}
              rate={only.rates.practicals.rate}
              detail={t("rates.practicalsDetail", only.rates.practicals as never)}
            />
            <Meter
              label={t("rates.attendance")}
              rate={only.rates.attendance.rate}
              detail={t("rates.attendanceDetail")}
            />
          </div>
          {!detail.syllabus ? (
            <EmptyState
              icon={BookX}
              title={t("noSyllabusTitle")}
              text={t("noSyllabus")}
            />
          ) : (
            detail.groups.map((g) => (
              <Panel
                key={g.id}
                title={g.name ?? t("noSequence")}
                action={
                  g.start && (
                    <span className="text-muted-foreground">
                      {day(g.start)} – {day(g.end)}
                    </span>
                  )
                }
              >
                <ul className="divide-y">
                  {g.lessons.map((l) => (
                    <li
                      key={l.id}
                      className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3"
                    >
                      <span className="min-w-0 flex-1 basis-60 font-semibold">
                        {l.number} · {l.title}
                        {l.isPractical && (
                          <span className="ml-2 rounded-md border px-1.5 text-sm">
                            {t("practicalShort")}
                          </span>
                        )}
                      </span>
                      <span className="w-40">
                        <span className="block text-sm text-muted-foreground">
                          {t(l.moved ? "plannedMoved" : "planned")}
                        </span>
                        {mayPlan && !l.doneOn ? (
                          <PlanDate
                            classId={only.classId}
                            lessonId={l.id}
                            date={l.plannedOn ?? ""}
                          />
                        ) : (
                          day(l.plannedOn)
                        )}
                      </span>
                      <span className="w-32">
                        <span className="block text-sm text-muted-foreground">
                          {t("done")}
                        </span>
                        {day(l.doneOn)}
                        {!!l.gap && l.gap > 0 && (
                          <span className="block text-sm">
                            {t("gapLate", { days: l.gap })}
                          </span>
                        )}
                        {!!l.gap && l.gap < 0 && (
                          <span className="block text-sm">
                            {t("gapEarly", { days: -l.gap })}
                          </span>
                        )}
                      </span>
                      <span className="sm:w-28">
                        {l.late && <StateBadge state="late" />}
                      </span>
                    </li>
                  ))}
                </ul>
              </Panel>
            ))
          )}
        </>
      ) : (
        <>
          {behind.length > 0 && (
            <Notice tone="late">
              <strong>{t("behindPairs", { count: behind.length })}</strong>
            </Notice>
          )}
          <div className="overflow-x-auto rounded-lg border bg-card max-md:hidden">
            <table className="w-full text-left">
              <thead className="border-b bg-muted">
                <tr>
                  {[
                    t("class"),
                    t("subject"),
                    t("rates.hours"),
                    t("rates.program"),
                    t("rates.practicals"),
                    t("rates.attendance"),
                    t("lateShort"),
                  ].map((h, i) => (
                    <th
                      key={h}
                      scope="col"
                      className={`px-3 py-2.5 align-bottom font-semibold ${i > 1 ? "text-right" : ""}`}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {lines.map((l) => (
                  <tr key={`${l.classId}:${l.subjectId}`} className="hover:bg-muted">
                    <td className="px-3 py-2.5 font-semibold whitespace-nowrap">
                      {l.className}
                    </td>
                    <td className="px-3 py-2.5">
                      <Link
                        href={link(l.classId, l.subjectId)}
                        className="font-semibold text-brand-ink underline underline-offset-4"
                      >
                        {l.subject}
                      </Link>
                      <span className="block text-sm text-muted-foreground">
                        {l.teachers.join(", ")}
                      </span>
                    </td>
                    {(["hours", "program", "practicals", "attendance"] as const).map(
                      (k) => (
                        <td key={k} className="px-3 py-2.5 text-right tabular-nums">
                          {percent(l.rates[k].rate)}
                        </td>
                      )
                    )}
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {l.rates.behind >= threshold ? (
                        <span className="rounded-md bg-[var(--state-late-soft)] px-2 py-1 font-bold text-[var(--state-late)]">
                          {l.rates.behind}
                        </span>
                      ) : (
                        l.rates.behind
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="flex flex-col gap-3 md:hidden">
            {lines.map((l) => (
              <li key={`${l.classId}:${l.subjectId}`}>
                <Link
                  href={link(l.classId, l.subjectId)}
                  className="block rounded-lg border bg-card p-4"
                >
                  <span className="block font-bold">
                    {l.className} · {l.subject}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {l.teachers.join(", ")}
                  </span>
                  <span className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1">
                    {(["hours", "program", "practicals", "attendance"] as const).map(
                      (k) => (
                        <span key={k} className="flex flex-col">
                          <span className="text-sm">{t(`rates.${k}`)}</span>
                          <strong className="tabular-nums">
                            {percent(l.rates[k].rate)}
                          </strong>
                        </span>
                      )
                    )}
                  </span>
                  {l.rates.behind >= threshold && (
                    <span className="mt-2 inline-block rounded-md bg-[var(--state-late-soft)] px-2 py-1 font-semibold text-[var(--state-late)]">
                      {t("behind", { count: l.rates.behind })}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="text-sm text-muted-foreground">
        {t("rates.note", {
          date: format.dateTime(settings.trackedFrom, {
            dateStyle: "long",
            timeZone: "UTC",
          }),
        })}
      </p>
    </>
  );
}
