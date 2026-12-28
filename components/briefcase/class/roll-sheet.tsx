"use client";

import { useTranslations } from "next-intl";
import { Bell, Save } from "lucide-react";
import { toast } from "sonner";
import { ScreenFrame } from "@/components/briefcase/ui";
import { Button } from "@/components/ui/button";
import { flushRolls, saveState } from "@/lib/briefcase/class-device";
import {
  type ClassLesson,
  countRoll,
  type RollEntry,
} from "@/lib/briefcase/class-rules";
import { cn } from "@/lib/utils";

const STATUSES = [
  { id: "present", tone: "bg-success/10 text-success" },
  { id: "late", tone: "bg-warning/10 text-warning" },
  { id: "absent", tone: "bg-destructive/10 text-destructive" },
] as const;

/** The roll call, taken from the pupils' seats: everyone is there until said
 *  otherwise. It is kept at once and leaves when there is a network. */
export function RollSheet({
  user,
  lesson,
  pupils,
  called,
  onBack,
  onSaved,
}: {
  user: string;
  lesson: ClassLesson;
  pupils: RollEntry[];
  called: boolean;
  onBack: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("classroom");
  const tRoll = useTranslations("discipline");
  const counts = countRoll(pupils);

  const mark = (id: string, status: (typeof STATUSES)[number]["id"]) =>
    saveState(user, lesson, {
      draft: pupils.map((p) =>
        p.id === id
          ? { ...p, absent: status === "absent", late: status === "late" }
          : p
      ),
    });
  const save = () => {
    const kept = saveState(user, lesson, {
      draft: undefined,
      roll: { pupils, takenAt: new Date().toISOString(), state: "waiting" },
    });
    if (!kept) {
      toast.error(t("deviceFull"));
      return;
    }
    // The lesson does not wait for the network.
    void flushRolls(user).then((refused) => {
      for (const { roll } of refused) {
        toast.error(t(`rollErrors.${roll?.error ?? "invalid"}`), { duration: 15_000 });
      }
    });
    onSaved();
  };

  return (
    <ScreenFrame
      title={t("roll")}
      back="/briefcase"
      onBack={onBack}
      footer={
        <div className="flex items-center justify-between gap-3">
          <p role="status" className="min-w-0 font-bold">
            {tRoll("summary", {
              present: counts.enrolled - counts.absent,
              absent: counts.absent,
              late: counts.late,
            })}
          </p>
          <Button type="button" size="lg" disabled={called || pupils.length === 0} onClick={save}>
            <Save aria-hidden />
            {t("saveRoll")}
          </Button>
        </div>
      }
    >
      <div>
        <h2 className="text-lg font-bold">
          {lesson.className} · {lesson.subject}
        </h2>
        <p className="text-muted-foreground">
          {pupils.length > 0 ? t("rollHint") : tRoll("noStudent")}
        </p>
      </div>
      <p className="flex items-start gap-2 text-muted-foreground">
        <Bell aria-hidden className="mt-0.5 size-4 shrink-0" />
        {t("rollTells")}
      </p>
      {pupils.length > 0 && (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
          {pupils.map((p, i) => (
            <li
              key={p.id}
              className={cn(
                "flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between",
                p.absent && "bg-destructive/5",
                p.late && "bg-warning/5"
              )}
            >
              <div className="min-w-0">
                <p id={`pupil-${p.id}`} className="font-semibold wrap-anywhere">
                  <span className="me-2 inline-block min-w-5 text-xs text-muted-foreground tabular-nums">
                    {i + 1}
                  </span>
                  {p.name}
                </p>
                {p.missedBefore && (
                  <p className="ps-7 text-xs font-medium text-warning">
                    {tRoll("missedBefore")}
                  </p>
                )}
              </div>
              <div
                role="radiogroup"
                aria-labelledby={`pupil-${p.id}`}
                className="grid shrink-0 grid-cols-3 gap-1 rounded-xl border bg-card p-1 sm:w-80"
              >
                {STATUSES.map(({ id, tone }) => {
                  const checked = id === (p.absent ? "absent" : p.late ? "late" : "present");
                  return (
                    <label
                      key={id}
                      className={cn(
                        "flex min-h-11 cursor-pointer items-center justify-center rounded-lg px-2 font-semibold whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50",
                        checked && tone
                      )}
                    >
                      <input
                        type="radio"
                        name={`status-${p.id}`}
                        checked={checked}
                        onChange={() => mark(p.id, id)}
                        className="sr-only"
                      />
                      {tRoll(`status.${id}`)}
                    </label>
                  );
                })}
              </div>
            </li>
          ))}
        </ul>
      )}
    </ScreenFrame>
  );
}
