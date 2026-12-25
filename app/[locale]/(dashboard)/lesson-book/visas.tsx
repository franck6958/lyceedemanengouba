"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ChevronRight, Stamp, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Link } from "@/i18n/navigation";
import type { VisaItem } from "@/lib/lesson-sessions";
import { visaSessions } from "./actions";

/** Sessions to stamp: those that fit in one go, the others one by one. */
export function Visas({ items }: { items: VisaItem[] }) {
  const t = useTranslations("lessonBook");
  const confirm = useConfirm();
  const [isPending, startTransition] = useTransition();
  // Kept as what was left out, so that new arrivals are proposed.
  const [left, setLeft] = useState<string[]>([]);
  // Lessons written before sessions had hours have nothing to compare.
  const fits = (i: VisaItem) => !i.issue || i.issue.kind === "noHours";
  const conform = items.filter(fits);
  const toRead = items.filter((i) => !fits(i));
  const chosen = conform.filter((i) => !left.includes(i.id));

  const stamp = async () => {
    const agreed = await confirm({
      icon: Stamp,
      title: t("visaTitle", { count: chosen.length }),
      description: t("visaText"),
      confirmLabel: t("visaMany", { count: chosen.length }),
    });
    if (!agreed) return;
    startTransition(async () => {
      const result = await visaSessions(
        chosen.map(({ id, version }) => ({ id, version })),
      );
      if ("error" in result) toast.error(t("errors.conflict"));
      else {
        toast.success(t("visaDone", { count: result.done }));
        if (result.skipped > 0)
          toast.warning(t("visaSkipped", { count: result.skipped }));
      }
    });
  };

  return (
    <>
      {conform.length > 0 && (
        <section className="rounded-2xl border bg-card shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4 sm:px-5">
            <div>
              <h2 className="font-bold">
                {t("conform", { count: conform.length })}
              </h2>
              <p className="text-sm text-muted-foreground">
                {t("conformText")}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
              <Button
                variant="ghost"
                size="sm"
                className="max-sm:min-h-11"
                onClick={() =>
                  setLeft(chosen.length > 0 ? conform.map((i) => i.id) : [])
                }
              >
                {t(chosen.length > 0 ? "chooseNone" : "chooseAll")}
              </Button>
              <Button
                className="max-sm:flex-1"
                disabled={isPending || chosen.length === 0}
                onClick={stamp}
              >
                <Stamp />
                {t("visaMany", { count: chosen.length })}
              </Button>
            </div>
          </div>
          <ul className="divide-y">
            {conform.map((i) => (
              <li key={i.id} className="flex items-center gap-1 pl-4 sm:pl-5">
                <label className="grid size-11 shrink-0 cursor-pointer place-items-center">
                  <Checkbox
                    checked={!left.includes(i.id)}
                    aria-label={`${i.className} · ${i.subject} · ${i.date}`}
                    onCheckedChange={(checked) =>
                      setLeft((now) =>
                        checked
                          ? now.filter((id) => id !== i.id)
                          : [...now, i.id],
                      )
                    }
                  />
                </label>
                <SessionLink item={i} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {toRead.length > 0 && (
        <section className="rounded-2xl border bg-card shadow-sm">
          <div className="border-b p-4 sm:px-5">
            <h2 className="font-bold">
              {t("toRead", { count: toRead.length })}
            </h2>
            <p className="text-sm text-muted-foreground">{t("toReadText")}</p>
          </div>
          <ul className="divide-y">
            {toRead.map((i) => (
              <li key={i.id} className="flex">
                <SessionLink item={i} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function SessionLink({ item: i }: { item: VisaItem }) {
  const t = useTranslations("lessonBook");
  const format = useFormatter();
  return (
    <Link
      href={`/lesson-book/${i.id}`}
      className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-sm transition-colors hover:bg-brand-soft"
    >
      <span className="min-w-0 flex-1">
        <span className="block font-bold wrap-anywhere">
          {i.className} · {i.subject}
        </span>
        <span className="block text-xs text-muted-foreground">
          {[
            i.teacher,
            format.dateTime(new Date(i.date), {
              weekday: "short",
              day: "numeric",
              month: "short",
              timeZone: "UTC",
            }),
            i.hours ?? t("noHours"),
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        <span className="mt-0.5 block truncate text-muted-foreground">
          {i.title || i.lesson}
        </span>
        {i.issue && i.issue.kind !== "noHours" && <Issue issue={i.issue} />}
      </span>
      <ChevronRight
        aria-hidden
        className="size-4 shrink-0 text-muted-foreground"
      />
    </Link>
  );
}

/** Why the session deserves a look before its visa. */
export function Issue({ issue }: { issue: NonNullable<VisaItem["issue"]> }) {
  const t = useTranslations("lessonBook.issues");
  const hours = (minutes: number) =>
    `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${String(minutes % 60).padStart(2, "0")}` : ""}`;
  return (
    <span className="mt-1 flex items-start gap-1.5 text-xs font-semibold text-warning">
      <TriangleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
      {issue.kind === "duration"
        ? t("duration", {
            declared: hours(issue.declared),
            planned: hours(issue.planned),
          })
        : t(issue.kind)}
    </span>
  );
}
