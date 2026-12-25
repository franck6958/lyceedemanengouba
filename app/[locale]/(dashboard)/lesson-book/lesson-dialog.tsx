"use client";

import { useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { LessonEntry } from "@/lib/lesson-book";
import {
  lessonNoteSchema,
  type LessonNoteValues,
} from "@/lib/validation/lesson-book";
import { saveLessonNote } from "./actions";

export type TeachingPair = {
  classId: string;
  className: string;
  subjectId: string;
  subject: string;
};

const pairKey = (classId: string, subjectId: string) =>
  `${classId}:${subjectId}`;

export function LessonDialog({
  entry,
  pairs,
  classId,
  today,
  onClose,
}: {
  /** Null to write a new one. */
  entry: LessonEntry | null;
  pairs: TeachingPair[];
  /** The class being looked at, proposed first. */
  classId: string | null;
  today: string;
  onClose: () => void;
}) {
  const t = useTranslations("lessonBook");
  const tCommon = useTranslations("common");
  const [isPending, startTransition] = useTransition();
  const candidates = pairs.filter((p) => !classId || p.classId === classId);
  // With several to choose from, nothing is chosen for the teacher.
  const proposed = candidates.length === 1 ? candidates[0] : null;
  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors },
  } = useForm<LessonNoteValues>({
    resolver: zodResolver(lessonNoteSchema),
    defaultValues: {
      class_id: entry?.classId ?? proposed?.classId ?? "",
      subject_id: entry?.subjectId ?? proposed?.subjectId ?? "",
      date: entry?.date ?? today,
      lesson: entry?.lesson ?? "",
      homework: entry?.homework ?? "",
      due_date: entry?.dueDate ?? "",
    },
  });
  const [chosenClass, chosenSubject, homework] = useWatch({
    control,
    name: ["class_id", "subject_id", "homework"],
  });

  const submit = (values: LessonNoteValues) =>
    startTransition(async () => {
      const result = await saveLessonNote(entry?.id ?? null, values);
      if ("error" in result) {
        toast.error(t("error"));
        return;
      }
      toast.success(t("saved"));
      onClose();
    });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t(entry ? "edit" : "add")}</DialogTitle>
          <DialogDescription>{t("visibleTo")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(submit)} className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="lesson_pair">{t("classSubject")}</Label>
              <Select
                value={chosenClass ? pairKey(chosenClass, chosenSubject) : ""}
                onValueChange={(value) => {
                  const pair = pairs.find(
                    (p) => pairKey(p.classId, p.subjectId) === value
                  );
                  if (!pair) return;
                  setValue("subject_id", pair.subjectId);
                  setValue("class_id", pair.classId, { shouldValidate: true });
                }}
              >
                <SelectTrigger
                  id="lesson_pair"
                  className="w-full"
                  aria-invalid={!!errors.class_id}
                >
                  <SelectValue placeholder={t("choose")} />
                </SelectTrigger>
                <SelectContent>
                  {pairs.map((p) => (
                    <SelectItem
                      key={pairKey(p.classId, p.subjectId)}
                      value={pairKey(p.classId, p.subjectId)}
                    >
                      {p.className} · {p.subject}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.class_id && (
                <p className="text-sm text-destructive">
                  {tCommon("requiredField")}
                </p>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="lesson_date">{t("date")}</Label>
              <Input
                id="lesson_date"
                type="date"
                aria-invalid={!!errors.date}
                {...register("date")}
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="lesson_text">{t("lesson")}</Label>
            <Textarea
              id="lesson_text"
              maxLength={1000}
              placeholder={t("lessonPlaceholder")}
              aria-invalid={!!errors.lesson}
              className="max-h-52"
              {...register("lesson")}
            />
            {errors.lesson && (
              <p className="text-sm text-destructive">
                {tCommon("requiredField")}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="lesson_homework">{t("homework")}</Label>
            <Textarea
              id="lesson_homework"
              maxLength={1000}
              placeholder={t("homeworkPlaceholder")}
              className="max-h-52"
              {...register("homework")}
            />
          </div>
          {homework.trim() && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="lesson_due">{t("dueDate")}</Label>
              <Input
                id="lesson_due"
                type="date"
                aria-invalid={!!errors.due_date}
                {...register("due_date")}
              />
              {errors.due_date && (
                <p className="text-sm text-destructive">{t("dueError")}</p>
              )}
            </div>
          )}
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
