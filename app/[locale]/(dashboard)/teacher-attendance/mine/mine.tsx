"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { CalendarPlus, QrCode, Send } from "lucide-react";
import { Notice, Panel } from "@/components/lesson-book/ui";
import { ExcuseCard } from "@/components/teacher-attendance/excuse-card";
import { LessonLine } from "@/components/teacher-attendance/lesson-line";
import { useRun } from "@/components/teacher-attendance/use-run";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Link, useRouter } from "@/i18n/navigation";
import { flushScans, useWaitingScans } from "@/lib/teacher-attendance/device";
import type { getMine } from "@/lib/teacher-attendance/queries";
import { withdrawAnnouncement } from "../actions";
import { ExcuseForm } from "./excuse-form";

export function Mine({
  userId,
  today,
  mine,
}: {
  userId: string;
  today: string;
  mine: Awaited<ReturnType<typeof getMine>>;
}) {
  const t = useTranslations("teacherAttendance");
  const router = useRouter();
  const confirm = useConfirm();
  const [isPending, run] = useRun();
  const waiting = useWaitingScans(userId);
  const [chosen, setChosen] = useState<string[]>([]);
  const [form, setForm] = useState<"explain" | "announce" | null>(null);
  const on = mine.mode !== "off";

  // What was scanned without network leaves as soon as this page is open.
  useEffect(() => {
    const send = async () => {
      if ((await flushScans(userId)).length > 0) router.refresh();
    };
    void send();
    window.addEventListener("online", send);
    return () => window.removeEventListener("online", send);
  }, [userId, router]);

  // A lesson explained or corrected meanwhile is no longer in the list.
  const picked = mine.toExplain.filter((r) => chosen.includes(r.sessionId!));

  return (
    <>
      {waiting > 0 && (
        <Notice tone="late">{t("mine.waitingScans", { count: waiting })}</Notice>
      )}
      {on && (
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button asChild className="h-14 sm:px-8">
            <Link href="/teacher-attendance/check-in">
              <QrCode className="size-5" />
              {t("mine.checkIn")}
            </Link>
          </Button>
          <Button
            variant="outline"
            className="sm:h-14"
            onClick={() => setForm("announce")}
          >
            <CalendarPlus />
            {t("mine.announce")}
          </Button>
        </div>
      )}

      {mine.toExplain.length > 0 && (
        <Panel
          title={t("mine.toExplain")}
          className="border-[var(--state-late)]"
        >
          <p className="-mt-2 mb-4">{t("mine.toExplainHint")}</p>
          <ul className="divide-y border-y">
            {mine.toExplain.map((r) => (
              <li key={r.key}>
                <label className="flex cursor-pointer items-center gap-4 py-3">
                  <Checkbox
                    className="size-6"
                    checked={chosen.includes(r.sessionId!)}
                    onCheckedChange={(checked) =>
                      setChosen((list) =>
                        checked === true
                          ? [...list, r.sessionId!]
                          : list.filter((id) => id !== r.sessionId)
                      )
                    }
                  />
                  <LessonLine row={r} dated />
                </label>
              </li>
            ))}
          </ul>
          <Button
            className="mt-4 w-full sm:w-auto"
            disabled={picked.length === 0}
            onClick={() => setForm("explain")}
          >
            <Send />
            {t("mine.explain", { count: picked.length })}
          </Button>
        </Panel>
      )}

      <Panel title={t("mine.today")}>
        {mine.today.length === 0 ? (
          <p className="text-muted-foreground">{t("mine.noLesson")}</p>
        ) : (
          <ul className="-my-3 divide-y">
            {mine.today.map((r) => (
              <li key={r.key} className="flex py-3">
                <LessonLine row={r} />
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {mine.excuses.length > 0 && (
        <Panel title={t("mine.sent")}>
          <ul className="-my-4 divide-y">
            {mine.excuses.map((e) => (
              <li key={e.id} className="py-4">
                <ExcuseCard excuse={e}>
                  {e.announced &&
                    e.status !== "refused" &&
                    e.lessons.length === 0 &&
                    e.endsAt! > mine.now && (
                      <Button
                        variant="outline"
                        className="self-start"
                        disabled={isPending}
                        onClick={async () => {
                          const yes = await confirm({
                            description: t("mine.withdrawConfirm"),
                            confirmLabel: t("mine.withdraw"),
                          });
                          if (yes) {
                            run(
                              () => withdrawAnnouncement(e.id),
                              t("mine.withdrawn")
                            );
                          }
                        }}
                      >
                        {t("mine.withdraw")}
                      </Button>
                    )}
                </ExcuseCard>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title={t("mine.history")}>
        {mine.past.length === 0 ? (
          <p className="text-muted-foreground">{t("mine.historyEmpty")}</p>
        ) : (
          <ul className="-my-3 divide-y">
            {mine.past.map((r) => (
              <li key={r.key} className="flex py-3">
                <LessonLine row={r} dated />
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {form && (
        <ExcuseForm
          lessons={
            form === "explain" ? picked.map((r) => r.sessionId!) : null
          }
          today={today}
          onClose={() => setForm(null)}
          onSent={() => {
            setForm(null);
            setChosen([]);
          }}
        />
      )}
    </>
  );
}
