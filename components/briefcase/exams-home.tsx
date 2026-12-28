"use client";

import { useFormatter, useTranslations } from "next-intl";
import {
  Check,
  ChevronRight,
  ClipboardCheck,
  FileLock2,
  Lock,
  MailCheck,
  Plus,
  Send,
} from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { EXAM_PARTS, type ExamCard } from "@/lib/briefcase/types";
import { BriefcaseTabs } from "./tabs";

export const examHref = (id: string) => `/briefcase/exams/${id}`;

export function useExamDay() {
  const format = useFormatter();
  return (day: string) =>
    format.dateTime(new Date(day), { day: "numeric", month: "long", timeZone: "UTC" });
}

const list = "divide-y overflow-hidden rounded-2xl border bg-card shadow-sm";
const row =
  "flex min-h-16 items-center gap-3 px-4 py-3 outline-none hover:bg-brand-soft/60 focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50";

/** The teacher's exams: those to send first, then the hidden ones. */
export function ExamsHome({ exams }: { exams: ExamCard[] }) {
  const t = useTranslations("exams");
  const tBriefcase = useTranslations("briefcase");
  const day = useExamDay();
  const of = (state: ExamCard["state"]) => exams.filter((e) => e.state === state);
  const toSend = of("to_send");
  // The nearest first: the others are the latest first.
  const coming = of("coming").reverse();
  const sent = of("sent");
  const add = (
    <Button asChild variant="outline" size="lg" className="w-full bg-card md:w-auto">
      <Link href="/briefcase/exams/new">
        <Plus aria-hidden />
        {t("add")}
      </Link>
    </Button>
  );

  return (
    <div className="flex flex-col gap-6 text-sm">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {tBriefcase("title")}
          </h1>
          <p className="mt-1 text-muted-foreground">{t("subtitle")}</p>
        </div>
        <div className="hidden md:block">{add}</div>
      </section>
      <BriefcaseTabs current="exams" />

      {exams.length === 0 && (
        <EmptyState icon={ClipboardCheck} title={t("emptyTitle")} text={t("empty")} />
      )}

      {toSend.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-bold tracking-tight">{t("toSend")}</h2>
          <ul className="grid gap-3 lg:grid-cols-2">
            {toSend.map((e) => (
              <li key={e.id} className="flex flex-col gap-4 rounded-2xl border bg-card p-4 shadow-sm">
                <Link
                  href={examHref(e.id)}
                  className="flex items-center gap-3 rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-warning/15 text-warning">
                    <FileLock2 className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold wrap-anywhere">
                      {e.title}, {e.subject}
                    </span>
                    <span className="block text-muted-foreground">
                      {[
                        e.className,
                        t("heldOn", { day: day(e.heldOn) }),
                        ...(e.graded ? [t("grades", { count: e.grades })] : []),
                      ].join(" · ")}
                    </span>
                  </span>
                  <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                </Link>
                <ul className="flex flex-wrap gap-2 text-xs font-semibold">
                  {EXAM_PARTS.map((part) => (
                    <li key={part}>
                      {e.parts[part] > 0 ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full chip-mint px-3 py-1.5 text-foreground!">
                          <Check aria-hidden className="size-3.5" />
                          {t(`parts.${part}`)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-input px-3 py-1.5 text-muted-foreground">
                          {t(`missing.${part}`)}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
                <Button asChild size="lg" className="w-full">
                  <Link href={`${examHref(e.id)}/send`}>
                    <Send aria-hidden />
                    {t("send")}
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {coming.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-bold tracking-tight">{t("coming")}</h2>
          <ul className={list}>
            {coming.map((e) => (
              <li key={e.id}>
                <Link href={examHref(e.id)} className={row}>
                  <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl chip-lavender">
                    <Lock className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold wrap-anywhere">
                      {e.title}, {e.subject}
                    </span>
                    <span className="block text-muted-foreground">
                      {[e.className, t("plannedOn", { day: day(e.heldOn) })].join(" · ")}
                    </span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full chip-lavender px-2.5 py-1 text-xs font-semibold text-foreground!">
                    <Lock aria-hidden className="size-3.5" />
                    {t("hidden")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {sent.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-bold tracking-tight">{t("sent")}</h2>
          <ul className={list}>
            {sent.map((e) => (
              <li key={e.id}>
                <Link href={examHref(e.id)} className={row}>
                  <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl chip-mint">
                    <MailCheck className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold wrap-anywhere">
                      {e.title}, {e.subject}
                    </span>
                    <span className="block text-muted-foreground">
                      {[e.className, t("readBy", { read: e.read, total: e.families })].join(" · ")}
                    </span>
                  </span>
                  <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-10 md:hidden">
        {add}
      </div>
    </div>
  );
}
