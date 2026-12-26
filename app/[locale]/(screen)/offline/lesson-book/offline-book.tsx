"use client";

import { useState } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { ArrowLeft, CloudOff } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { SessionForm } from "@/components/lesson-book/session-form";
import { LessonSync } from "@/components/lesson-book/sync";
import { Notice, StateBadge } from "@/components/lesson-book/ui";
import { Button } from "@/components/ui/button";
import {
  useMounted,
  useOnline,
  usePlan,
  useWaiting,
} from "@/lib/lesson-book/device";
import { instant } from "@/lib/lesson-book/rules";
import type { FormData, OfflinePlan } from "@/lib/lesson-book/types";

export function OfflineBook() {
  const mounted = useMounted();
  const plan = usePlan();
  const t = useTranslations("lessonBook");
  const locale = useLocale();
  const online = useOnline();
  return (
    <main className="mx-auto text-sm flex w-full max-w-6xl flex-col gap-5 px-4 py-6">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      {online && mounted ? (
        <Notice tone="ok">
          <p>{t("backOnline")}</p>
          {/* A full load: this page only knows what the device kept. */}
          <a
            href={`/${locale}/lesson-book`}
            className="inline-flex min-h-11 items-center font-semibold underline"
          >
            {t("openOnline")}
          </a>
        </Notice>
      ) : (
        <Notice>{t("offlineHint")}</Notice>
      )}
      {mounted &&
        (plan ? (
          <Kept plan={plan} />
        ) : (
          <EmptyState
            icon={CloudOff}
            title={t("noPlanTitle")}
            text={t("noPlan")}
          />
        ))}
    </main>
  );
}

function Kept({ plan }: { plan: OfflinePlan }) {
  const t = useTranslations("lessonBook");
  const format = useFormatter();
  const waiting = useWaiting(plan.userId);
  const [open, setOpen] = useState<FormData | null>(null);

  if (open) {
    return (
      <>
        <Button
          variant="ghost"
          className="self-start"
          onClick={() => setOpen(null)}
        >
          <ArrowLeft />
          {t("back")}
        </Button>
        <SessionForm
          key={open.key}
          user={plan.userId}
          data={open}
          offline
          onDone={() => setOpen(null)}
        />
      </>
    );
  }
  const days = [...new Set(plan.sessions.map((s) => s.values.date))].sort();
  return (
    <>
      <LessonSync user={plan.userId} ready={false} />
      <p className="text-muted-foreground">
        {t("preparedAt", {
          date: format.dateTime(new Date(plan.preparedAt), {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: "Africa/Douala",
          }),
        })}
      </p>
      {days.map((d) => (
        <section key={d}>
          <h2 className="mb-2 text-lg font-bold first-letter:uppercase">
            {format.dateTime(new Date(d), {
              weekday: "long",
              day: "numeric",
              month: "long",
              timeZone: "UTC",
            })}
          </h2>
          <ul className="divide-y rounded-2xl border bg-card shadow-sm">
            {plan.sessions
              .filter((s) => s.values.date === d)
              .map((s) => {
                const kept = waiting.find((w) => w.key === s.key);
                return (
                  <li key={s.key}>
                    <button
                      type="button"
                      onClick={() => setOpen(s)}
                      className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3.5 text-start hover:bg-brand-soft"
                    >
                      <span className="w-28 font-semibold tabular-nums">
                        {s.values.startTime} – {s.values.endTime}
                      </span>
                      <span className="min-w-0 flex-1 basis-40 font-bold">
                        {s.options.className} · {s.options.subject}
                      </span>
                      {kept ? (
                        <span className="text-sm font-semibold">
                          {t("onDevice")}
                        </span>
                      ) : (
                        <StateBadge
                          state={
                            s.status ??
                            (new Date() <
                            instant(s.values.date, s.values.startTime)
                              ? "next"
                              : "todo")
                          }
                        />
                      )}
                    </button>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
      {days.length === 0 && <p>{t("nothing")}</p>}
    </>
  );
}
