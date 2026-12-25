import { getTranslations } from "next-intl/server";
import { ArrowLeft, ArrowRight, CalendarPlus, ChevronRight } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { LinkPending } from "@/components/link-pending";
import { Link } from "@/i18n/navigation";
import {
  ADMIN_ROLES,
  REGISTRAR_ROLES,
  requireRole,
} from "@/lib/auth/session";
import {
  findYearPair,
  getYearPair,
  IN_CLASS,
  nextYearLabel,
} from "@/lib/next-year";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";
import { CopyClasses, CreateYear, StartYear } from "./year-steps";

/** The change of school year, class by class. */
export default async function NextYearPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const profile = await requireRole(...REGISTRAR_ROLES);
  const { establishmentId } = profile;
  const isAdmin = ADMIN_ROLES.includes(profile.role);
  const [t, tSections, { from: asked }] = await Promise.all([
    getTranslations("nextYear"),
    getTranslations("sections"),
    searchParams,
  ]);
  const [pair, pairs] = await Promise.all([
    findYearPair(establishmentId, asked),
    getYearPair(establishmentId),
  ]);

  const back = (
    <Link
      href={pair?.isPast ? "/classes/next-year" : "/classes"}
      className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-semibold text-brand-ink hover:underline"
    >
      <ArrowLeft aria-hidden className="size-4" />
      {t(pair?.isPast ? "backToYear" : "backToClasses")}
    </Link>
  );

  if (!pair) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <EmptyState
          icon={CalendarPlus}
          title={t("noYearTitle")}
          text={t("noYearText")}
        />
      </div>
    );
  }

  const { from, to } = pair;
  const [classes, targets, decided] = await Promise.all([
    prisma.class.findMany({
      where: { schoolYearId: from.id },
      select: {
        id: true,
        name: true,
        sectionId: true,
        section: { select: { code: true } },
        _count: { select: { enrollments: { where: IN_CLASS } } },
      },
      orderBy: [{ section: { code: "asc" } }, { name: "asc" }],
    }),
    to
      ? prisma.class.findMany({
          where: { schoolYearId: to.id },
          select: { name: true, sectionId: true },
        })
      : [],
    prisma.enrollment.groupBy({
      by: ["classId", "outcome"],
      where: { schoolYearId: from.id, outcome: { not: null }, ...IN_CLASS },
      _count: true,
    }),
  ]);

  const rows = classes
    .filter((c) => c._count.enrollments > 0)
    .map((c) => {
      const of = (outcome: string) =>
        decided.find((d) => d.classId === c.id && d.outcome === outcome)
          ?._count ?? 0;
      const promoted = of("promoted");
      const repeating = of("repeating");
      const leaving = of("leaving");
      return {
        id: c.id,
        name: c.name,
        section: c.section.code,
        total: c._count.enrollments,
        done: promoted + repeating + leaving,
        promoted,
        repeating,
        leaving,
      };
    });
  const missing = classes.filter(
    (c) =>
      !targets.some((x) => x.sectionId === c.sectionId && x.name === c.name)
  ).length;
  const total = rows.reduce((n, r) => n + r.total, 0);
  const done = rows.reduce((n, r) => n + r.done, 0);
  const previous = !pair.isPast ? pairs?.previous : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        {back}
        <section className="rounded-2xl border bg-grad-soft p-6">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {t("title")}
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-2 font-semibold">
            {from.label}
            <ArrowRight aria-hidden className="size-4 text-brand-ink" />
            <span className="sr-only">{t("to")}</span>
            {to?.label ?? nextYearLabel(from.label, from.startDate, from.endDate)}
          </p>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {t("subtitle")}
          </p>
        </section>
      </div>

      {previous?.to && (
        <p className="rounded-2xl border bg-card px-5 py-4 text-sm shadow-sm">
          {t("previousText", { from: previous.from.label, to: previous.to.label })}{" "}
          <Link
            href={`/classes/next-year?from=${previous.from.id}`}
            className="font-semibold text-brand-ink underline-offset-4 hover:underline"
          >
            {t("previousLink")}
          </Link>
        </p>
      )}

      <ol className="flex flex-col gap-4">
        <Step
          number={1}
          done={!!to}
          title={t("step1")}
          text={
            to
              ? t("step1Done", { year: to.label })
              : t(isAdmin ? "step1Text" : "step1Admin")
          }
        >
          {!to && isAdmin && (
            <CreateYear
              label={nextYearLabel(from.label, from.startDate, from.endDate)}
            />
          )}
        </Step>

        <Step
          number={2}
          done={!!to && missing === 0}
          title={t("step2")}
          text={
            to && missing === 0
              ? t("step2Done", { count: targets.length })
              : t("step2Text")
          }
        >
          {to && missing > 0 && <CopyClasses fromYearId={from.id} count={missing} />}
        </Step>

        <Step
          number={3}
          done={total > 0 && done === total}
          title={t("step3")}
          text={t("step3Text", { done, total })}
        >
          {to && targets.length > 0 && rows.length > 0 && (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {rows.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/classes/next-year/${c.id}`}
                    className="flex h-full items-center gap-3 rounded-xl border p-4 transition-colors hover:border-primary/60 hover:bg-brand-soft/40"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2 font-semibold">
                        {c.name}
                        <span className="text-xs font-normal text-muted-foreground">
                          {tSections(c.section)}
                        </span>
                      </span>
                      <span
                        className={cn(
                          "mt-0.5 block text-sm",
                          c.done === c.total
                            ? "font-semibold text-success"
                            : "text-muted-foreground"
                        )}
                      >
                        {t("classProgress", { done: c.done, total: c.total })}
                      </span>
                      {c.done > 0 && (
                        <span className="mt-1 block text-xs text-muted-foreground">
                          {t("classOutcomes", {
                            promoted: c.promoted,
                            repeating: c.repeating,
                            leaving: c.leaving,
                          })}
                        </span>
                      )}
                      <span
                        aria-hidden
                        className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted"
                      >
                        <span
                          className="block h-full rounded-full bg-grad-brand"
                          style={{ width: `${(c.done / c.total) * 100}%` }}
                        />
                      </span>
                    </span>
                    <LinkPending>
                      <ChevronRight
                        aria-hidden
                        className="size-5 shrink-0 text-muted-foreground"
                      />
                    </LinkPending>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Step>

        <Step
          number={4}
          done={!!to?.isCurrent}
          title={t("step4")}
          text={
            to?.isCurrent
              ? t("step4Done", { year: to.label })
              : t(isAdmin ? "step4Text" : "step4Admin")
          }
        >
          {to && !to.isCurrent && isAdmin && targets.length > 0 && (
            <StartYear yearId={to.id} label={to.label} undecided={total - done} />
          )}
        </Step>
      </ol>
    </div>
  );
}

function Step({
  number,
  done,
  title,
  text,
  children,
}: {
  number: number;
  done: boolean;
  title: string;
  text: string;
  children?: React.ReactNode;
}) {
  return (
    <li className="flex flex-col gap-4 rounded-2xl border bg-card p-5 shadow-sm sm:p-6">
      <div className="flex items-start gap-4">
        <span
          aria-hidden
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-full font-bold",
            done ? "chip-mint" : "chip-lavender"
          )}
        >
          {done ? "✓" : number}
        </span>
        <div className="min-w-0">
          <h2 className="font-bold">{title}</h2>
          <p className="mt-0.5 max-w-2xl text-sm text-muted-foreground">{text}</p>
        </div>
      </div>
      {children}
    </li>
  );
}
