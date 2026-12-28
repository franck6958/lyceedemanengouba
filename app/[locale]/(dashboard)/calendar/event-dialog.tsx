"use client";

import { useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { Gavel, NotebookPen } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAttempt } from "@/components/use-attempt";
import type { CalendarEvent } from "@/lib/events";
import {
  schoolEventSchema,
  type SchoolEventValues,
} from "@/lib/validation/events";
import { saveEvent } from "./actions";

export type EventOptions = {
  sections: { id: string; code: "FR" | "EN" }[];
  classes: { id: string; name: string }[];
};

const KINDS = [
  { value: "exam", icon: NotebookPen },
  { value: "council", icon: Gavel },
] as const;

const SCHOOL = "school";

export function EventDialog({
  event,
  day,
  classes,
  sections,
  onClose,
}: EventOptions & {
  /** Null to add one. */
  event: CalendarEvent | null;
  day: string;
  onClose: () => void;
}) {
  const t = useTranslations("calendar");
  const tCommon = useTranslations("common");
  const tSections = useTranslations("sections");
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    control,
    formState: { errors },
  } = useForm<SchoolEventValues>({
    resolver: zodResolver(schoolEventSchema),
    defaultValues: {
      kind: event?.kind ?? "exam",
      title: event?.title ?? "",
      start_date: event?.start ?? day,
      end_date: event?.end ?? day,
      start_time: event?.startTime ?? "",
      end_time: event?.endTime ?? "",
      room: event?.room ?? "",
      note: event?.note ?? "",
      section_id: event?.sectionId ?? "",
      class_id: event?.classId ?? "",
    },
  });
  const [kind, sectionId, classId] = useWatch({
    control,
    name: ["kind", "section_id", "class_id"],
  });
  const audience = classId
    ? `class:${classId}`
    : sectionId
      ? `section:${sectionId}`
      : SCHOOL;

  const submit = (values: SchoolEventValues) =>
    startTransition(async () => {
      const result = await attempt(saveEvent(event?.id ?? null, values));
      if (result === null) return;
      if ("error" in result) {
        toast.error(t("error"));
        return;
      }
      toast.success(t("saved"));
      onClose();
    });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        className="max-h-[calc(100svh-2rem)] overflow-y-auto"
      >
        <DialogHeader>
          <DialogTitle>{t(event ? "edit" : "add")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(submit)} className="flex flex-col gap-4">
          <fieldset className="grid grid-cols-2 gap-2">
            <legend className="sr-only">{t("kind")}</legend>
            {KINDS.map(({ value, icon: Icon }) => (
              <label
                key={value}
                className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-sm font-medium transition-colors hover:bg-accent has-checked:border-primary has-checked:bg-brand-soft has-checked:text-brand-ink has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50"
              >
                <input
                  type="radio"
                  value={value}
                  className="sr-only"
                  {...register("kind")}
                />
                <Icon aria-hidden className="size-4 shrink-0" />
                {t(`kinds.${value}`)}
              </label>
            ))}
          </fieldset>
          <p className="text-xs text-muted-foreground">
            {t(`visibility.${kind}`)}
          </p>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="event_title">{t("name")}</Label>
            <Input
              id="event_title"
              maxLength={100}
              placeholder={t(`placeholder.${kind}`)}
              aria-invalid={!!errors.title}
              {...register("title")}
            />
            {errors.title && (
              <p className="text-sm text-destructive">
                {tCommon("requiredField")}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="event_audience">{t("audience")}</Label>
            <Select
              value={audience}
              onValueChange={(value) => {
                const [type, id] = value.split(":");
                setValue("class_id", type === "class" ? id : "");
                setValue("section_id", type === "section" ? id : "");
              }}
            >
              <SelectTrigger id="event_audience" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SCHOOL}>{t("wholeSchool")}</SelectItem>
                {sections.map((s) => (
                  <SelectItem key={s.id} value={`section:${s.id}`}>
                    {tSections(s.code)}
                  </SelectItem>
                ))}
                {classes.map((c) => (
                  <SelectItem key={c.id} value={`class:${c.id}`}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="event_start">{t("firstDay")}</Label>
              <Input
                id="event_start"
                type="date"
                {...register("start_date", {
                  onChange: (e) => {
                    // Most last one day: the end follows.
                    if (getValues("end_date") < e.target.value) {
                      setValue("end_date", e.target.value);
                    }
                  },
                })}
              />
              {errors.start_date && (
                <p className="text-sm text-destructive">
                  {tCommon("requiredField")}
                </p>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="event_end">{t("lastDay")}</Label>
              <Input id="event_end" type="date" {...register("end_date")} />
              {errors.end_date && (
                <p className="text-sm text-destructive">{t("endBefore")}</p>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="event_from">{t("from")}</Label>
              <Input id="event_from" type="time" {...register("start_time")} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="event_to">{t("until")}</Label>
              <Input id="event_to" type="time" {...register("end_time")} />
              {errors.end_time && (
                <p className="text-sm text-destructive">{t("endBefore")}</p>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="event_room">{t("room")}</Label>
            <Input id="event_room" maxLength={60} {...register("room")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="event_note">{t("note")}</Label>
            <Textarea
              id="event_note"
              maxLength={500}
              className="max-h-40"
              {...register("note")}
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={isPending}>
              {tCommon("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
