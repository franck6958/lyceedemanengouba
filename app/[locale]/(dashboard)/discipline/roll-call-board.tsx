"use client";

import { useEffect, useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Clock,
  LoaderCircle,
} from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import { LinkPending } from "@/components/link-pending";
import { Pager, usePaged } from "@/components/pager";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Full rows with two, three or four classes side by side. */
const CLASSES_PER_PAGE = 12;

type ClassStatus = {
  id: string;
  name: string;
  done: boolean;
  absent: number;
  /** Roll calls taken and expected that day. */
  taken: number;
  planned: number;
};

const addDays = (date: string, days: number) => {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Every class with its roll call for one day, and the choice of the day. */
export function RollCallBoard({
  date,
  today,
  groups,
}: {
  date: string;
  today: string;
  groups: { label: string; classes: ClassStatus[] }[];
}) {
  const t = useTranslations("discipline");
  const format = useFormatter();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // The day in the field, ahead of the page while it is being typed.
  const [typed, setTyped] = useState(date);
  const [shownDate, setShownDate] = useState(date);
  if (shownDate !== date) {
    setShownDate(date);
    setTyped(date);
  }

  const goTo = (next: string) => {
    if (next === date) return;
    startTransition(() =>
      router.replace(
        next === today ? "/discipline" : `/discipline?date=${next}`,
        { scroll: false }
      )
    );
  };

  // Typing "24" goes through "2": wait until the date has settled.
  useEffect(() => {
    if (typed === date || typed < "2000-01-01") return;
    const timer = setTimeout(
      () =>
        startTransition(() =>
          router.replace(`/discipline?date=${typed}`, { scroll: false })
        ),
      600
    );
    return () => clearTimeout(timer);
  }, [typed, date, router]);

  const all = groups.flatMap((g) => g.classes);
  const done = all.reduce((sum, c) => sum + c.taken, 0);
  const planned = all.reduce((sum, c) => sum + c.planned, 0);
  const absent = all.reduce((sum, c) => sum + c.absent, 0);

  return (
    <>
      <div className="flex flex-col gap-4 rounded-2xl border bg-card p-4 shadow-sm sm:p-5 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <p className="font-bold first-letter:uppercase">
            {format.dateTime(new Date(date), {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
              timeZone: "UTC",
            })}
          </p>
          <p role="status" className="text-sm text-muted-foreground">
            {t("progress", { done, total: planned })}
            {done > 0 && ` · ${t("absent", { count: absent })}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label={t("previousDay")}
            onClick={() => goTo(addDays(date, -1))}
          >
            <ChevronLeft />
          </Button>
          <Input
            type="date"
            aria-label={t("date")}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            className="min-w-36 flex-1 md:w-40"
          />
          <Button
            variant="outline"
            size="icon"
            aria-label={t("nextDay")}
            onClick={() => goTo(addDays(date, 1))}
          >
            {isPending ? (
              <LoaderCircle className="animate-spin" />
            ) : (
              <ChevronRight />
            )}
          </Button>
          {date !== today && (
            <Button
              variant="outline"
              className="max-sm:w-full"
              onClick={() => goTo(today)}
            >
              {t("today")}
            </Button>
          )}
        </div>
      </div>

      {groups.map(({ label, classes }) => (
        <div
          key={label}
          className={cn(
            "flex flex-col gap-3 transition-opacity",
            isPending && "opacity-50"
          )}
        >
          {groups.length > 1 && (
            <h3 className="text-sm font-bold tracking-tight">{label}</h3>
          )}
          <ClassCards label={label} classes={classes} date={date} />
        </div>
      ))}
    </>
  );
}

/** The classes of one section, one page at a time. */
function ClassCards({
  label,
  classes,
  date,
}: {
  label: string;
  classes: ClassStatus[];
  date: string;
}) {
  const t = useTranslations("discipline");
  const { rows, pager } = usePaged(classes, CLASSES_PER_PAGE);
  return (
    <>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        {rows.map((c) => {
          const Icon = c.done ? CircleCheck : Clock;
          return (
            <li key={c.id}>
              <Link
                href={`/discipline/${c.id}/${date}`}
                className="flex h-full items-center gap-3 rounded-2xl border bg-card p-3.5 shadow-sm transition-colors hover:border-brand-ink/40 hover:bg-brand-soft sm:p-4"
              >
                <LinkPending>
                  <Icon
                    aria-hidden
                    className={cn(
                      "size-5 shrink-0",
                      c.done ? "text-success" : "text-warning"
                    )}
                  />
                </LinkPending>
                <span className="min-w-0">
                  <span className="block font-semibold wrap-break-word">
                    {c.name}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {c.taken > 0
                      ? t("absent", { count: c.absent })
                      : t("notDone")}
                    {c.planned > 1 && (
                      <span className="block">
                        {t("lessonsCalled", {
                          taken: c.taken,
                          planned: c.planned,
                        })}
                      </span>
                    )}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {pager.total > CLASSES_PER_PAGE && <Pager {...pager} label={label} />}
    </>
  );
}
