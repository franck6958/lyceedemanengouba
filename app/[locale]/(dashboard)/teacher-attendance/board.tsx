"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  CalendarX2,
  Check,
  Clock,
  EllipsisVertical,
  History,
  MessageCircle,
  Phone,
  Undo2,
  UserX,
} from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Panel } from "@/components/lesson-book/ui";
import {
  LessonLine,
  useMoments,
} from "@/components/teacher-attendance/lesson-line";
import { useRun } from "@/components/teacher-attendance/use-run";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Link, useRouter } from "@/i18n/navigation";
import type { Board as BoardData } from "@/lib/teacher-attendance/queries";
import { metresText } from "@/lib/teacher-attendance/rules";
import type { LessonRow } from "@/lib/teacher-attendance/types";
import { cn } from "@/lib/utils";
import { whatsappLink } from "@/lib/whatsapp";
import { approve, decideLesson, restoreOne } from "./actions";
import { LessonDialog, type LessonQuestion } from "./lesson-dialogs";

const REFRESH_MS = 30_000;

/** Absent, or perhaps absent. */
const MISSING: LessonRow["state"][] = [
  "to_confirm",
  "announced",
  "awaiting",
  "under_review",
  "justified",
  "unjustified",
];
/** Nearer than this, the distance says nothing. */
const FAR_METRES = 100;
/** Three abreast on a phone. */
const URGENT = "max-sm:flex-1 max-sm:px-2! max-sm:[&_svg]:hidden";
type Filter = "all" | "absent" | "going";

export function Board({
  board,
  isToday,
  trial,
  decides,
}: {
  board: BoardData;
  isToday: boolean;
  trial: boolean;
  decides: boolean;
}) {
  const t = useTranslations("teacherAttendance.board");
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("all");
  const [question, setQuestion] = useState<LessonQuestion | null>(null);

  useEffect(() => {
    if (!isToday) return;
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [isToday, router]);

  const { rows } = board;
  const urgent = rows.filter((r) => r.state === "to_confirm");
  const doubtful = rows.filter((r) => r.check);
  const others = rows.filter((r) => r.state !== "to_confirm");
  const shown = others.filter(
    (r) =>
      filter === "all" ||
      (filter === "going" ? r.going : MISSING.includes(r.state))
  );
  const item = (row: LessonRow, checking = false) => (
    <Item
      key={row.key}
      row={row}
      trial={trial}
      decides={decides}
      checking={checking}
      ask={(kind) => setQuestion({ kind, row })}
    />
  );
  const stats = [
    { label: t("absentTeachers"), value: board.absentTeachers, alarm: false },
    ...(isToday
      ? [{ label: t("withoutTeacher"), value: board.withoutTeacher, alarm: true }]
      : []),
    { label: t("toConfirm"), value: board.toConfirm, alarm: true },
  ];

  return (
    <>
      <dl className={cn("grid gap-3", isToday ? "grid-cols-3" : "grid-cols-2")}>
        {stats.map((s) => (
          <div
            key={s.label}
            className={cn(
              "flex flex-col-reverse justify-end rounded-lg border bg-card p-3 sm:p-4",
              s.alarm && s.value > 0 && "border-[var(--state-late)]"
            )}
          >
            <dt className="text-sm leading-snug text-muted-foreground sm:text-base">
              {s.label}
            </dt>
            <dd
              className={cn(
                "text-3xl font-bold tabular-nums",
                s.alarm && s.value > 0 && "text-[var(--state-late)]"
              )}
            >
              {s.value}
            </dd>
          </div>
        ))}
      </dl>

      {urgent.length > 0 && (
        <Panel title={t("toConfirm")} className="border-[var(--state-late)]">
          <ul className="-my-4 divide-y">{urgent.map((r) => item(r))}</ul>
        </Panel>
      )}
      {doubtful.length > 0 && (
        <Panel title={t("toCheck")}>
          <p className="-mt-2 mb-4 text-muted-foreground">{t("toCheckHint")}</p>
          <ul className="-mb-4 divide-y border-t">
            {doubtful.map((r) => item(r, true))}
          </ul>
        </Panel>
      )}

      {rows.length === 0 ? (
        <EmptyState icon={CalendarX2} title={t("empty")} text={t("emptyText")} />
      ) : (
        <Panel
          title={t("lessons")}
          action={
            <div role="group" aria-label={t("filter")} className="flex gap-1 max-sm:-mx-1 max-sm:[&_button]:px-2.5">
              {(
                [
                  ["all", t("all")],
                  ["absent", t("filterAbsent")],
                  ...(isToday ? [["going", t("filterGoing")] as const] : []),
                ] as const
              ).map(([key, label]) => (
                <Button
                  key={key}
                  size="sm"
                  variant={filter === key ? "default" : "ghost"}
                  aria-pressed={filter === key}
                  onClick={() => setFilter(key)}
                >
                  {label}
                </Button>
              ))}
            </div>
          }
        >
          {shown.length === 0 ? (
            <p className="text-muted-foreground">{t("noMatch")}</p>
          ) : (
            <ul className="-mb-4 divide-y border-t">{shown.map((r) => item(r))}</ul>
          )}
        </Panel>
      )}
      {board.changes.length > 0 && <Changes changes={board.changes} />}
      {isToday && (
        <p className="text-sm text-muted-foreground">{t("refresh")}</p>
      )}
      {question && (
        <LessonDialog
          key={`${question.kind}:${question.row.key}`}
          question={question}
          trial={trial}
          onClose={() => setQuestion(null)}
        />
      )}
    </>
  );
}

function Item({
  row,
  trial,
  decides,
  checking,
  ask,
}: {
  row: LessonRow;
  trial: boolean;
  decides: boolean;
  /** Among the check-ins to look at. */
  checking: boolean;
  ask: (kind: LessonQuestion["kind"]) => void;
}) {
  const t = useTranslations("teacherAttendance.board");
  const tDoubts = useTranslations("teacherAttendance.doubts");
  const locale = useLocale();
  const { at, time } = useMoments();
  const [isPending, run] = useRun();
  const { state } = row;
  const ref = {
    staffId: row.staffId,
    classId: row.classId,
    date: row.date,
    startTime: row.startTime,
  };
  const present = () =>
    run(() => decideLesson(ref, { to: "present" }), t("saved"));

  const settled = ["under_review", "justified", "unjustified"].includes(state);
  // Only those who answer explanations change a lesson that has one.
  const canDecide = !row.own && state !== "next" && (decides || !settled);
  const urgent = state === "to_confirm";
  const missing = MISSING.includes(state);
  const chat =
    row.letter && row.phone ? whatsappLink(row.phone, row.letter) : null;

  const more = [
    canDecide &&
      !urgent &&
      !missing && {
        icon: UserX,
        label: t("confirmAbsent"),
        act: () => ask("absent"),
      },
    canDecide &&
      !urgent &&
      state !== "present" && { icon: Check, label: t("present"), act: present },
    canDecide &&
      !urgent && { icon: Clock, label: t("late"), act: () => ask("late") },
    canDecide &&
      row.sessionId &&
      missing && {
        icon: Undo2,
        label: t("cancelAlert"),
        act: () => ask("cancelled"),
      },
    !settled &&
      state !== "present" &&
      state !== "late" &&
      state !== "cancelled" && {
        icon: CalendarX2,
        label: t("change"),
        act: () => ask("change"),
      },
  ].filter((a) => !!a);

  return (
    <li
      className={cn(
        "relative flex flex-col gap-3 py-4 lg:flex-row lg:items-center",
        // Room for the menu, in the corner on phones.
        "max-lg:[&>div:first-child]:pr-11",
        isPending && "opacity-60"
      )}
    >
      <LessonLine row={row} badge={!urgent}>
        <p className="font-semibold wrap-break-word">{row.teacher}</p>
        {urgent && row.autoAt && (
          <p className="text-sm">
            {t(trial ? "autoAtTrial" : "autoAt", { time: time(row.autoAt) })}
          </p>
        )}
        {row.messageAt && missing && (
          <p className="text-sm text-muted-foreground">
            {t("messageAt", { date: at(row.messageAt) })}
          </p>
        )}
        {row.note && <p className="text-sm">{row.note}</p>}
        {checking && row.check && (
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {row.check.doubts.map((d) => (
              <li
                key={d}
                className="rounded-md border border-input px-2 py-0.5 text-sm"
              >
                {tDoubts(d)}
              </li>
            ))}
            {(row.check.distance ?? 0) >= FAR_METRES && (
              <li className="px-1 py-0.5 text-sm text-muted-foreground">
                {t("distance", {
                  distance: metresText(row.check.distance!, locale),
                })}
              </li>
            )}
          </ul>
        )}
        {row.own && (urgent || checking) && (
          <p className="text-sm font-semibold">{t("own")}</p>
        )}
      </LessonLine>

      <div className="flex items-center gap-2 empty:hidden max-lg:has-[>:only-child]:contents lg:justify-end">
        {urgent && canDecide && (
          <>
            <Button
              className={URGENT}
              disabled={isPending}
              onClick={() => ask("absent")}
            >
              <UserX />
              {t("confirmAbsent")}
            </Button>
            <Button
              className={URGENT}
              variant="outline"
              disabled={isPending}
              onClick={present}
            >
              <Check />
              {t("present")}
            </Button>
            <Button
              className={URGENT}
              variant="outline"
              disabled={isPending}
              onClick={() => ask("late")}
            >
              <Clock />
              {t("late")}
            </Button>
          </>
        )}
        {checking && row.check && !row.own && (
          <>
            <Button
              className={URGENT}
              variant="outline"
              disabled={isPending}
              onClick={() => run(() => approve(row.check!.id), t("saved"))}
            >
              <Check />
              {t("approve")}
            </Button>
            {!missing && (
              <Button
                className={URGENT}
                variant="outline"
                disabled={isPending}
                onClick={() => ask("absent")}
              >
                <UserX />
                {t("notThere")}
              </Button>
            )}
          </>
        )}
        {(more.length > 0 || chat || row.phone || decides) && !checking && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-11 max-lg:absolute max-lg:top-2 max-lg:-right-2"
                disabled={isPending}
                aria-label={t("more", { name: row.teacher })}
              >
                <EllipsisVertical />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-60">
              {more.map(({ icon: Icon, label, act }) => (
                <DropdownMenuItem key={label} onSelect={act} className="min-h-11">
                  <Icon />
                  {label}
                </DropdownMenuItem>
              ))}
              {row.phone && missing && (
                <DropdownMenuItem asChild className="min-h-11">
                  <a href={`tel:${row.phone.replace(/[^\d+]/g, "")}`}>
                    <Phone />
                    {t("call")}
                  </a>
                </DropdownMenuItem>
              )}
              {chat && (
                <DropdownMenuItem asChild className="min-h-11">
                  <a href={chat} target="_blank" rel="noreferrer">
                    <MessageCircle />
                    {t("whatsapp")}
                  </a>
                </DropdownMenuItem>
              )}
              {decides && (
                <DropdownMenuItem asChild className="min-h-11">
                  <Link
                    href={`/teacher-attendance/staff/${row.staffId}?month=${row.date.slice(0, 7)}`}
                  >
                    <History />
                    {t("history")}
                  </Link>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </li>
  );
}

function Changes({ changes }: { changes: BoardData["changes"] }) {
  const t = useTranslations("teacherAttendance.board");
  const { day } = useMoments();
  const [isPending, run] = useRun();
  return (
    <Panel title={t("changes")}>
      <ul className="-my-4 divide-y">
        {changes.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-3 py-4">
            <div className="min-w-0 flex-1 basis-60">
              <p className="font-bold wrap-break-word">
                {day(c.date)}, {c.startTime} – {c.endTime} · {c.subject} ·{" "}
                {c.className}
              </p>
              <p className="wrap-break-word">{c.teacher}</p>
              <p className="text-sm text-muted-foreground wrap-break-word">
                {[
                  c.to
                    ? t("movedTo", {
                        date: day(c.to.date),
                        start: c.to.startTime,
                        end: c.to.endTime,
                      })
                    : t("cancelled"),
                  c.to?.room,
                  c.reason,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <Button
              variant="outline"
              disabled={isPending}
              onClick={() => run(() => restoreOne(c.id), t("saved"))}
            >
              <Undo2 />
              {t("restore")}
            </Button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
