"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { LoaderCircle } from "lucide-react";
import { Field } from "@/components/lesson-book/ui";
import { useRun } from "@/components/teacher-attendance/use-run";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { LessonRow } from "@/lib/teacher-attendance/types";
import { TEXT_MAX } from "@/lib/validation/teacher-attendance";
import { changeOne, decideLesson } from "./actions";

export type LessonQuestion = {
  kind: "absent" | "late" | "cancelled" | "change";
  row: LessonRow;
};

/** Minutes since the lesson started, for a teacher who has just come in. */
function lateNow(row: LessonRow) {
  const start = new Date(`${row.date}T${row.startTime}:00+01:00`).getTime();
  const end = new Date(`${row.date}T${row.endTime}:00+01:00`).getTime();
  const now = Date.now();
  return now > start && now < end
    ? Math.max(1, Math.floor((now - start) / 60_000))
    : 10;
}

export function LessonDialog({
  question: { kind, row },
  trial,
  onClose,
}: {
  question: LessonQuestion;
  trial: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("teacherAttendance");
  const [isPending, run] = useRun();
  const [move, setMove] = useState(false);
  const [late] = useState(() => lateNow(row));
  const ref = {
    staffId: row.staffId,
    classId: row.classId,
    date: row.date,
    startTime: row.startTime,
  };

  const submit = (data: FormData) => {
    const text = (key: string) => String(data.get(key) ?? "");
    run(
      () =>
        kind === "change"
          ? changeOne(ref, {
              move: move
                ? {
                    date: text("date"),
                    startTime: text("start"),
                    endTime: text("end"),
                    room: text("room"),
                  }
                : null,
              reason: text("reason"),
            })
          : decideLesson(ref, {
              to: kind,
              lateMinutes:
                kind === "late" ? Number(text("minutes")) : undefined,
              note: kind === "cancelled" ? text("note") : undefined,
            }),
      t("board.saved"),
      onClose
    );
  };

  const words = {
    absent: {
      title: t("absentDialog.title", { name: row.teacher }),
      text: t(trial ? "absentDialog.textTrial" : "absentDialog.text"),
      confirm: t("absentDialog.confirm"),
    },
    late: {
      title: t("lateDialog.title", { name: row.teacher }),
      text: null,
      confirm: t("lateDialog.confirm"),
    },
    cancelled: {
      title: t("cancelDialog.title"),
      text: t("cancelDialog.text"),
      confirm: t("cancelDialog.confirm"),
    },
    change: {
      title: t("changeDialog.title"),
      text: null,
      confirm: t("changeDialog.confirm"),
    },
  }[kind];

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{words.title}</DialogTitle>
          <DialogDescription>
            {row.subject} · {row.className} · {row.startTime} – {row.endTime}
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-w-0 flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit(new FormData(e.currentTarget));
          }}
        >
          {words.text && <p>{words.text}</p>}
          {kind === "late" && (
            <Field label={t("lateDialog.minutes")}>
              <Input
                name="minutes"
                type="number"
                inputMode="numeric"
                min={1}
                max={600}
                required
                defaultValue={late}
              />
            </Field>
          )}
          {kind === "cancelled" && (
            <Field label={t("cancelDialog.note")}>
              <Textarea
                name="note"
                required
                rows={3}
                maxLength={TEXT_MAX}
                placeholder={t("cancelDialog.notePlaceholder")}
              />
            </Field>
          )}
          {kind === "change" && (
            <>
              <fieldset className="flex flex-col gap-1">
                <legend className="mb-1 font-semibold">
                  {t("changeDialog.kind")}
                </legend>
                {[false, true].map((value) => (
                  <label
                    key={String(value)}
                    className="flex min-h-11 cursor-pointer items-center gap-3"
                  >
                    <input
                      type="radio"
                      name="kind"
                      className="size-5 accent-primary"
                      checked={move === value}
                      onChange={() => setMove(value)}
                    />
                    {t(value ? "changeDialog.move" : "changeDialog.cancel")}
                  </label>
                ))}
              </fieldset>
              {move && (
                <div className="grid grid-cols-2 gap-4">
                  <Field label={t("changeDialog.date")} className="col-span-2">
                    <Input
                      name="date"
                      type="date"
                      required
                      defaultValue={row.date}
                    />
                  </Field>
                  <Field label={t("changeDialog.start")}>
                    <Input
                      name="start"
                      type="time"
                      required
                      defaultValue={row.startTime}
                    />
                  </Field>
                  <Field label={t("changeDialog.end")}>
                    <Input
                      name="end"
                      type="time"
                      required
                      defaultValue={row.endTime}
                    />
                  </Field>
                  <Field label={t("changeDialog.room")} className="col-span-2">
                    <Input
                      name="room"
                      maxLength={60}
                      defaultValue={row.room ?? ""}
                    />
                  </Field>
                </div>
              )}
              <Field label={t("changeDialog.reason")}>
                <Input name="reason" maxLength={TEXT_MAX} />
              </Field>
            </>
          )}
          <DialogFooter>
            <Button type="submit" disabled={isPending}>
              {isPending && <LoaderCircle className="animate-spin" />}
              {words.confirm}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
