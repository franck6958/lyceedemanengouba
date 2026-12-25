"use client";

import { useEffect } from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  BellRing,
  CalendarOff,
  CircleCheck,
  ClipboardList,
  CloudOff,
  Gavel,
  type LucideIcon,
  NotebookPen,
  TriangleAlert,
  UserPlus,
  UsersRound,
  Wallet,
  X,
} from "lucide-react";
import { FullscreenButton } from "@/components/fullscreen-button";
import { Button } from "@/components/ui/button";
import { Link, useRouter } from "@/i18n/navigation";
import type { LiveSchool } from "@/lib/live";
import { useSchoolClock } from "@/lib/use-school-clock";
import { cn } from "@/lib/utils";

const REFRESH_MS = 30_000;
/** Figures older than this are no longer live: the network is down. */
const STALE_MS = 2 * 60_000;

/** Reads the figures again and again, and keeps the screen on. */
function useLive(today: string) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      router.refresh();
      void keepOn();
    };
    let lock: WakeLockSentinel | undefined;
    const keepOn = async () => {
      // Refused on battery saving, or missing on older browsers.
      lock = await navigator.wakeLock?.request("screen").catch(() => undefined);
    };
    void keepOn();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release().catch(() => {});
    };
  }, [router]);

  const clock = useSchoolClock();
  // A new day: a full load also renews the session of a screen left open.
  const newDay = clock !== "" && clock.slice(0, 10) !== today;
  useEffect(() => {
    if (!newDay) return;
    const timer = setTimeout(() => window.location.reload(), 5_000);
    return () => clearTimeout(timer);
  }, [newDay]);
  return clock;
}

export function LiveScreen({ school }: { school: LiveSchool }) {
  const t = useTranslations("live");
  const format = useFormatter();
  const clock = useLive(school.today);
  // The clock ticks every 20 seconds, which is when this is looked at again.
  const stale =
    clock !== "" &&
    Date.parse(`${clock}:00+01:00`) + 59_000 - school.readAt > STALE_MS;
  const counted = school.present + school.absent;
  const { alerts, fees, missing } = school;
  const money = (amount: number) => `${format.number(amount)} FCFA`;

  const alertList: { key: string; count: number; icon: LucideIcon; href: string }[] =
    [
      { key: "late", count: alerts.late, icon: ClipboardList, href: "/discipline" },
      { key: "absences", count: alerts.absences, icon: UsersRound, href: "/discipline" },
      { key: "sanctions", count: alerts.sanctions, icon: Gavel, href: "/discipline" },
      { key: "overdue", count: alerts.overdue, icon: Wallet, href: "/fees" },
      { key: "requests", count: alerts.requests, icon: UserPlus, href: "/settings/users" },
    ].filter((a) => a.count > 0);

  return (
    <div className="flex min-h-dvh flex-col bg-landing">
      <header className="glass sticky top-0 z-20 flex items-center gap-3 border-b px-3 py-2.5 sm:px-5">
        <Button asChild variant="ghost" size="icon">
          <Link href="/dashboard" aria-label={t("close")} title={t("close")}>
            <X className="size-5" />
          </Link>
        </Button>
        <div className="min-w-0 leading-tight">
          <h1 className="truncate font-bold tracking-tight sm:text-lg">
            {t("title")}
          </h1>
          <p
            role="status"
            className={cn(
              "flex items-center gap-1.5 truncate text-xs",
              stale ? "font-semibold text-destructive" : "text-muted-foreground"
            )}
          >
            {stale ? (
              <CloudOff aria-hidden className="size-3.5" />
            ) : (
              <span aria-hidden className="relative flex size-2">
                <span className="absolute size-2 rounded-full bg-success motion-safe:animate-ping" />
                <span className="size-2 rounded-full bg-success" />
              </span>
            )}
            {t(stale ? "offline" : "live")}
          </p>
        </div>
        <div className="ml-auto flex items-center gap-3">
          <p className="text-right leading-tight">
            <span className="block text-xl font-bold tabular-nums sm:text-3xl">
              {clock.slice(11) || "--:--"}
            </span>
            <span className="block text-xs text-muted-foreground first-letter:uppercase max-sm:hidden">
              {format.dateTime(new Date(school.today), {
                dateStyle: "full",
                timeZone: "UTC",
              })}
            </span>
          </p>
          <FullscreenButton />
        </div>
      </header>

      <main className="grid flex-1 content-start gap-4 p-4 sm:p-6 lg:grid-cols-12 lg:gap-6">
        {school.holiday && (
          <p className="flex items-center gap-3 rounded-2xl border bg-card px-5 py-4 text-lg font-bold shadow-sm lg:col-span-12">
            <CalendarOff aria-hidden className="size-6 text-warning" />
            {t("holiday", { name: school.holiday })}
          </p>
        )}

        <section className="flex flex-col justify-between gap-6 rounded-3xl border bg-grad-soft p-6 shadow-sm sm:p-8 lg:col-span-7">
          <h2 className="text-lg font-bold">{t("presentTitle")}</h2>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <p>
              <span className="block text-7xl leading-none font-bold tracking-tighter tabular-nums sm:text-9xl">
                {format.number(school.present)}
              </span>
              <span className="mt-3 block text-muted-foreground sm:text-lg">
                {counted === 0
                  ? t("noRollCall")
                  : t("ofCounted", { counted, enrolled: school.enrolled })}
              </span>
            </p>
            <dl className="flex gap-8">
              <Figure label={t("absent")} tone="text-destructive">
                {format.number(school.absent)}
              </Figure>
              <Figure label={t("arrivals")} tone="text-brand-ink">
                {format.number(school.arrivals)}
              </Figure>
            </dl>
          </div>
          <Bar
            label={t("presentShare")}
            value={counted ? school.present / counted : 0}
          />
        </section>

        <section className="flex flex-col gap-5 rounded-3xl border bg-card p-6 shadow-sm sm:p-8 lg:col-span-5">
          <h2 className="flex items-baseline justify-between gap-3 text-lg font-bold">
            {t("missingTitle")}
            <span className="text-3xl tabular-nums sm:text-5xl">
              {missing.length}
            </span>
          </h2>
          {school.planned === 0 ? (
            <p className="text-muted-foreground">{t("noLessons")}</p>
          ) : missing.length === 0 ? (
            <p className="flex items-center gap-3 text-lg font-semibold text-success">
              <CircleCheck aria-hidden className="size-6" />
              {t("allDone", { count: school.done })}
            </p>
          ) : (
            <ul className="flex max-h-72 flex-wrap content-start gap-2 overflow-y-auto">
              {missing.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/discipline/${c.id}/${school.today}`}
                    className={cn(
                      "flex min-h-11 items-center gap-2 rounded-xl border px-4 py-2 font-semibold",
                      c.late
                        ? "border-destructive/40 bg-destructive/10 text-destructive"
                        : "hover:bg-brand-soft"
                    )}
                  >
                    {c.name}
                    {c.start && (
                      <span className="text-sm font-normal opacity-80">
                        {c.start}
                      </span>
                    )}
                    {c.late && <span className="sr-only">({t("late")})</span>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Bar
            label={t("rollCallShare")}
            value={school.planned ? school.done / school.planned : 0}
          />
        </section>

        {fees && (
          <section className="flex flex-col justify-between gap-5 rounded-3xl border bg-card p-6 shadow-sm sm:p-8 lg:col-span-7">
            <h2 className="text-lg font-bold">{t("feesTitle")}</h2>
            <p>
              <span className="block text-4xl leading-none font-bold tracking-tight tabular-nums sm:text-6xl">
                {money(fees.today)}
              </span>
              <span className="mt-2 block text-muted-foreground sm:text-lg">
                {t("payments", { count: fees.payments })}
              </span>
            </p>
            <dl className="flex flex-wrap gap-x-10 gap-y-3">
              <Figure label={t("month")}>{money(fees.month)}</Figure>
              <Figure label={t("year")}>{money(fees.year)}</Figure>
            </dl>
            <Bar
              label={t("feesShare", { due: money(fees.due) })}
              value={fees.due ? Math.min(1, fees.year / fees.due) : 0}
            />
          </section>
        )}

        <section
          className={cn(
            "flex flex-col gap-5 rounded-3xl border bg-card p-6 shadow-sm sm:p-8",
            fees ? "lg:col-span-5" : "lg:col-span-12"
          )}
        >
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <BellRing aria-hidden className="size-5 text-brand-ink" />
            {t("alertsTitle")}
          </h2>
          {alertList.length === 0 ? (
            <p className="flex items-center gap-3 text-lg font-semibold text-success">
              <CircleCheck aria-hidden className="size-6" />
              {t("noAlert")}
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {alertList.map(({ key, count, icon: Icon, href }) => (
                <li key={key}>
                  <Link
                    href={href}
                    className="flex min-h-12 items-center gap-3 rounded-xl bg-warning/10 px-4 py-2.5 font-semibold transition-colors hover:bg-warning/20"
                  >
                    {key === "late" ? (
                      <TriangleAlert
                        aria-hidden
                        className="size-5 shrink-0 text-destructive"
                      />
                    ) : (
                      <Icon
                        aria-hidden
                        className="size-5 shrink-0 text-warning"
                      />
                    )}
                    {t(`alerts.${key}`, { count })}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {school.events.length > 0 && (
          <section className="flex flex-col gap-4 rounded-3xl border bg-card p-6 shadow-sm sm:p-8 lg:col-span-12">
            <h2 className="text-lg font-bold">{t("eventsTitle")}</h2>
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              {school.events.map((e) => {
                const Icon = e.kind === "exam" ? NotebookPen : Gavel;
                return (
                  <li
                    key={e.id}
                    className="flex items-start gap-3 rounded-xl border p-4"
                  >
                    <Icon
                      aria-hidden
                      className="mt-0.5 size-5 shrink-0 text-brand-ink"
                    />
                    <span className="min-w-0">
                      <span className="block font-semibold wrap-anywhere">
                        {e.title}
                      </span>
                      <span className="block text-sm text-muted-foreground">
                        {[e.className, e.startTime, e.room]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}

function Figure({
  label,
  tone,
  children,
}: {
  label: string;
  tone?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className={cn("text-2xl font-bold tabular-nums sm:text-3xl", tone)}>
        {children}
      </dd>
    </div>
  );
}

function Bar({ label, value }: { label: string; value: number }) {
  const format = useFormatter();
  const percent = format.number(value, {
    style: "percent",
    maximumFractionDigits: 0,
  });
  return (
    <div>
      <p className="mb-1.5 flex justify-between gap-3 text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-semibold tabular-nums">{percent}</span>
      </p>
      <div aria-hidden className="h-3 overflow-hidden rounded-full bg-primary/15">
        <div
          className="h-full rounded-full bg-grad-tri transition-[width] duration-700"
          style={{ width: `${value * 100}%` }}
        />
      </div>
    </div>
  );
}
