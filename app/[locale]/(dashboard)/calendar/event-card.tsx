"use client";

import { useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  Clock,
  Gavel,
  MapPin,
  NotebookPen,
  Pencil,
  Presentation,
  Trash2,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useAttempt } from "@/components/use-attempt";
import { Link } from "@/i18n/navigation";
import type { CalendarEvent } from "@/lib/events";
import { cn } from "@/lib/utils";
import { deleteEvent } from "./actions";

/** One exam or council, in full. */
export function EventCard({
  event: e,
  today,
  canManage,
  canDeliberate,
  onEdit,
}: {
  event: CalendarEvent;
  today: string;
  canManage: boolean;
  canDeliberate: boolean;
  onEdit: () => void;
}) {
  const t = useTranslations("calendar");
  const tCommon = useTranslations("common");
  const tSections = useTranslations("sections");
  const format = useFormatter();
  const confirm = useConfirm();
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();

  // Browsers and the server do not write date ranges alike.
  const day = (date: string, dateStyle: "full" | "long") =>
    format.dateTime(new Date(date), { dateStyle, timeZone: "UTC" });
  const dates =
    e.start === e.end
      ? day(e.start, "full")
      : t("period", { start: day(e.start, "long"), end: day(e.end, "long") });
  const Icon = e.kind === "exam" ? NotebookPen : Gavel;
  const isPast = e.end < today;

  const remove = async () => {
    const agreed = await confirm({
      icon: Trash2,
      destructive: true,
      title: t("deleteTitle", { name: e.title }),
      description: t("deleteText"),
      confirmLabel: tCommon("delete"),
    });
    if (!agreed) return;
    startTransition(async () => {
      const result = await attempt(deleteEvent(e.id));
      if (result === null) return;
      if ("error" in result) toast.error(t("error"));
      else toast.success(t("deleted"));
    });
  };

  return (
    <li
      id={`event-${e.id}`}
      className={cn(
        "flex scroll-mt-28 items-start gap-4 rounded-2xl border bg-card p-4 shadow-sm target:border-primary target:ring-[3px] target:ring-ring/30",
        isPast && "opacity-70"
      )}
    >
      <span
        aria-hidden
        className={cn(
          "grid size-11 shrink-0 place-items-center rounded-xl",
          e.kind === "exam" ? "chip-lavender" : "chip-mint"
        )}
      >
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-bold wrap-anywhere">{e.title}</p>
        <p className="text-sm text-muted-foreground first-letter:uppercase">
          {dates}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Badge variant="secondary">{t(`kinds.${e.kind}`)}</Badge>
          <Badge variant="secondary">
            <UsersRound aria-hidden />
            {e.className ??
              (e.sectionCode ? tSections(e.sectionCode) : t("wholeSchool"))}
          </Badge>
          {e.startTime && (
            <Badge variant="secondary">
              <Clock aria-hidden />
              {e.endTime ? `${e.startTime} – ${e.endTime}` : e.startTime}
            </Badge>
          )}
          {e.room && (
            <Badge variant="secondary">
              <MapPin aria-hidden />
              {e.room}
            </Badge>
          )}
        </div>
        {e.note && (
          <p className="mt-2 text-sm whitespace-pre-line wrap-anywhere">
            {e.note}
          </p>
        )}
        {e.kind === "council" && e.classId && canDeliberate && (
          <Button asChild variant="outline" size="sm" className="mt-3">
            <Link href={`/classes/${e.classId}/council`}>
              <Presentation />
              {t("openCouncil")}
            </Link>
          </Button>
        )}
      </div>
      {canManage && (
        <div className="flex shrink-0 max-sm:flex-col">
          <Button
            size="icon"
            variant="ghost"
            disabled={isPending}
            aria-label={`${tCommon("edit")} : ${e.title}`}
            onClick={onEdit}
            className="text-muted-foreground"
          >
            <Pencil />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            disabled={isPending}
            aria-label={`${tCommon("delete")} : ${e.title}`}
            onClick={remove}
            className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 />
          </Button>
        </div>
      )}
    </li>
  );
}
