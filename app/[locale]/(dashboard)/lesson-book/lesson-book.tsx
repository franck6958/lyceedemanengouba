"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  ChevronLeft,
  ChevronRight,
  NotebookText,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/empty-state";
import { LessonCard } from "@/components/lesson-entry";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Link, useRouter } from "@/i18n/navigation";
import type { LessonEntry } from "@/lib/lesson-book";
import { deleteLessonNote } from "./actions";
import { LessonDialog, type TeachingPair } from "./lesson-dialog";

const ALL = "all";

export function LessonBook({
  entries,
  pairs,
  classes,
  classId,
  today,
  from,
  to,
  previous,
  next,
  canWrite,
}: {
  entries: LessonEntry[];
  pairs: TeachingPair[];
  classes: { id: string; name: string }[];
  classId: string | null;
  today: string;
  /** Monday and Sunday of the week shown. */
  from: string;
  to: string;
  previous: string;
  next: string;
  canWrite: boolean;
}) {
  const t = useTranslations("lessonBook");
  const format = useFormatter();
  const router = useRouter();
  const [editing, setEditing] = useState<LessonEntry | "new" | null>(null);

  const href = (week: string, klass = classId) =>
    `/lesson-book?week=${week}${klass ? `&class=${klass}` : ""}`;
  const day = (date: string) =>
    format.dateTime(new Date(date), {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  const dates = [...new Set(entries.map((e) => e.date))];

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 rounded-xl border bg-card p-1 shadow-sm">
          <Button asChild size="icon" variant="ghost">
            <Link href={href(previous)} aria-label={t("previousWeek")}>
              <ChevronLeft />
            </Link>
          </Button>
          <p className="min-w-40 text-center text-sm font-semibold">
            {t("week", { start: day(from), end: day(to) })}
          </p>
          <Button asChild size="icon" variant="ghost">
            <Link href={href(next)} aria-label={t("nextWeek")}>
              <ChevronRight />
            </Link>
          </Button>
        </div>
        {classes.length > 1 && (
          <Select
            value={classId ?? ALL}
            onValueChange={(value) =>
              router.push(href(from, value === ALL ? null : value))
            }
          >
            <SelectTrigger aria-label={t("class")} className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t("allClasses")}</SelectItem>
              {classes.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {canWrite && pairs.length > 0 && (
          <Button className="sm:ml-auto" onClick={() => setEditing("new")}>
            <Plus />
            {t("add")}
          </Button>
        )}
      </div>

      {entries.length === 0 ? (
        <EmptyState
          icon={NotebookText}
          title={t("emptyTitle")}
          text={t(
            canWrite
              ? pairs.length > 0
                ? "emptyTeacher"
                : "noAssignment"
              : "emptyStaff"
          )}
        />
      ) : (
        dates.map((date) => (
          <section key={date} className="flex flex-col gap-2.5">
            <h2 className="text-sm font-semibold text-muted-foreground first-letter:uppercase">
              {format.dateTime(new Date(date), {
                dateStyle: "full",
                timeZone: "UTC",
              })}
            </h2>
            <ul className="flex flex-col gap-3">
              {entries
                .filter((e) => e.date === date)
                .map((e) => (
                  <LessonCard key={e.id} entry={e} withClass>
                    {canWrite && (
                      <EntryActions entry={e} onEdit={() => setEditing(e)} />
                    )}
                  </LessonCard>
                ))}
            </ul>
          </section>
        ))
      )}

      {editing && (
        <LessonDialog
          entry={editing === "new" ? null : editing}
          pairs={pairs}
          classId={classId}
          today={today}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function EntryActions({
  entry,
  onEdit,
}: {
  entry: LessonEntry;
  onEdit: () => void;
}) {
  const t = useTranslations("lessonBook");
  const tCommon = useTranslations("common");
  const confirm = useConfirm();
  const [isPending, startTransition] = useTransition();
  const name = `${entry.className} · ${entry.subject}`;

  const remove = async () => {
    const agreed = await confirm({
      icon: Trash2,
      destructive: true,
      title: t("deleteTitle"),
      description: t("deleteText"),
      confirmLabel: tCommon("delete"),
    });
    if (!agreed) return;
    startTransition(async () => {
      const result = await deleteLessonNote(entry.id);
      if ("error" in result) toast.error(t("error"));
      else toast.success(t("deleted"));
    });
  };

  return (
    <div className="flex shrink-0 max-sm:flex-col">
      <Button
        size="icon"
        variant="ghost"
        disabled={isPending}
        aria-label={`${tCommon("edit")} : ${name}`}
        onClick={onEdit}
        className="text-muted-foreground"
      >
        <Pencil />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        disabled={isPending}
        aria-label={`${tCommon("delete")} : ${name}`}
        onClick={remove}
        className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
      >
        <Trash2 />
      </Button>
    </div>
  );
}
