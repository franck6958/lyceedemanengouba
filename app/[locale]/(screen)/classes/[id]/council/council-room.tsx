"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ListOrdered,
  Maximize,
  Minimize,
  TriangleAlert,
  X,
} from "lucide-react";
import { StudentPhoto } from "@/components/child-links";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useRouter } from "@/i18n/navigation";
import type { CouncilForm } from "@/components/council-decisions";
import { generateRemark } from "@/lib/council-remark";
import type { RemarkLang } from "@/lib/council-messages";
import type {
  CouncilRoomData,
  RoomRecord,
  RoomStudent,
} from "@/lib/council-room";
import type { YearDecision } from "@/lib/report-card-fields";
import { cn } from "@/lib/utils";
import { saveRemark } from "../../../../(dashboard)/grades/actions";
import { useMark } from "./council-charts";
import { CouncilStudent } from "./council-student";
import { CouncilSummary } from "./council-summary";

export type RoomForm = CouncilForm & { decision: YearDecision | null };

const NOTHING_TICKED = {
  workBlame: false,
  conductWarning: false,
  conductBlame: false,
  honourRoll: false,
  encouragements: false,
  congratulations: false,
};

/** The council is sitting: a student without a remark starts with the one their
 *  results suggest. Nothing is stored before "save". */
function toForm(
  student: RoomStudent,
  record: RoomRecord,
  lang: RemarkLang
): RoomForm {
  const council = record.council ?? NOTHING_TICKED;
  return {
    remark: record.remark || generateRemark(student.results, council, lang),
    keepRemark: false,
    councilHeld: true,
    council,
    decision: record.decision,
  };
}

function without<T>(all: Record<string, T>, id: string) {
  return Object.fromEntries(Object.entries(all).filter(([key]) => key !== id));
}

const onFullscreen = (change: () => void) => {
  document.addEventListener("fullscreenchange", change);
  return () => document.removeEventListener("fullscreenchange", change);
};

/** "none" where the browser has no full screen, such as on an iPhone. */
function useFullscreen() {
  return useSyncExternalStore(
    onFullscreen,
    () =>
      document.fullscreenEnabled
        ? document.fullscreenElement
          ? "on"
          : "off"
        : "none",
    () => "none"
  );
}

export function StudentFace({
  student,
  className,
}: {
  student: RoomStudent;
  className?: string;
}) {
  return student.photoUrl ? (
    <StudentPhoto src={student.photoUrl} className={className} />
  ) : (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center bg-grad-nav font-bold text-white dark:text-[#140f22]",
        className
      )}
    >
      {`${student.lastName.charAt(0)}${student.firstName.charAt(0)}`.toUpperCase()}
    </span>
  );
}

export function CouncilRoom({
  classId,
  className,
  term,
  remarkLang,
  room,
}: {
  classId: string;
  className: string;
  term: { id: string; name: string };
  remarkLang: RemarkLang;
  room: CouncilRoomData;
}) {
  const t = useTranslations("council");
  const router = useRouter();
  const confirm = useConfirm();
  const mark = useMark();
  const fullscreen = useFullscreen();
  const [byMerit, setByMerit] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  /** What was changed and is not stored yet. */
  const [drafts, setDrafts] = useState<Record<string, RoomForm>>({});
  /** Saved since the page was opened, until the page itself catches up. */
  const [saved, setSaved] = useState<Record<string, RoomRecord>>({});
  const [failed, setFailed] = useState<Record<string, true>>({});

  const recordOf = (s: RoomStudent) => saved[s.id] ?? s.record;
  const isDone = (s: RoomStudent) => recordOf(s).council !== null;
  const students = byMerit
    ? [...room.students].sort((a, b) => (b.average ?? -1) - (a.average ?? -1))
    : room.students;

  // Opens on the first student still to be decided. Null: the summary.
  const [currentId, setCurrentId] = useState<string | null>(
    () => room.students.find((s) => s.record.council === null)?.id ?? null
  );
  const index = students.findIndex((s) => s.id === currentId);
  const current = index === -1 ? null : students[index];
  const done = room.students.filter(isDone).length;
  const hasDrafts = Object.keys(drafts).length > 0;

  const goTo = useCallback((id: string | null) => {
    setCurrentId(id);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);
  const previousId = current
    ? students[index - 1]?.id
    : students[students.length - 1].id;
  const nextId = current ? (students[index + 1]?.id ?? null) : undefined;

  // The arrows turn the pages, as with slides.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
      if (
        (e.target as Element).closest?.(
          "input, textarea, select, [role=dialog], [role=combobox], [role=listbox]"
        ) ||
        document.querySelector("[role=dialog], [role=listbox]")
      ) {
        return;
      }
      if (e.key === "ArrowLeft" && previousId) goTo(previousId);
      if (e.key === "ArrowRight" && nextId !== undefined) goTo(nextId);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo, previousId, nextId]);

  useEffect(() => {
    if (!hasDrafts) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasDrafts]);

  const close = async () => {
    if (
      hasDrafts &&
      !(await confirm({
        title: t("leaveTitle"),
        description: t("leaveText", { count: Object.keys(drafts).length }),
        confirmLabel: t("leaveConfirm"),
        cancelLabel: t("leaveCancel"),
        icon: TriangleAlert,
      }))
    ) {
      return;
    }
    if (document.fullscreenElement) await document.exitFullscreen();
    router.push(`/classes/${classId}`);
  };

  /** The next student comes at once; the answer of the server follows. */
  const save = async (student: RoomStudent, form: RoomForm) => {
    setDrafts((all) => ({ ...all, [student.id]: form }));
    setFailed((all) => without(all, student.id));
    goTo(nextId ?? null);
    const result = await saveRemark({
      student_id: student.id,
      term_id: term.id,
      remark: form.remark,
      // The parents are told when the report cards of the class are sent.
      notify_results: false,
      details: {
        ...student.conduct,
        ...form.council,
        ...(room.isLastTerm ? { decision: form.decision } : {}),
      },
    }).catch(() => ({ error: "failed" as const }));
    if ("error" in result && result.error) {
      setFailed((all) => ({ ...all, [student.id]: true }));
      toast.error(
        t("saveError", { name: `${student.lastName} ${student.firstName}` }),
        {
          duration: 12_000,
          action: { label: t("goBack"), onClick: () => goTo(student.id) },
        }
      );
      return;
    }
    setSaved((all) => ({
      ...all,
      [student.id]: {
        remark: form.remark.trim(),
        council: form.council,
        decision: form.decision,
      },
    }));
    // Changed again in the meantime: that is still to be saved.
    setDrafts((all) =>
      all[student.id] === form ? without(all, student.id) : all
    );
  };

  return (
    <div className="flex min-h-dvh flex-col bg-landing lg:h-dvh lg:overflow-hidden">
      <header className="glass sticky top-0 z-20 flex items-center gap-2 border-b px-3 py-2.5 sm:gap-4 sm:px-5">
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("close")}
          title={t("close")}
          onClick={close}
        >
          <X className="size-5" />
        </Button>
        <div className="min-w-0 leading-tight">
          <h1 className="truncate font-bold tracking-tight sm:text-lg">
            {t("title")} · {className}
          </h1>
          <p className="truncate text-xs text-muted-foreground">{term.name}</p>
        </div>
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <div className="hidden items-center gap-3 md:flex">
            <span
              role="progressbar"
              aria-label={t("progressLabel")}
              aria-valuenow={done}
              aria-valuemin={0}
              aria-valuemax={room.students.length}
              className="h-2 w-36 overflow-hidden rounded-full bg-primary/20 xl:w-56"
            >
              <span
                className="block h-full rounded-full bg-grad-tri transition-[width] duration-500"
                style={{ width: `${(done / room.students.length) * 100}%` }}
              />
            </span>
            <span className="text-sm font-semibold whitespace-nowrap tabular-nums">
              {t("decided", { done, total: room.students.length })}
            </span>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="h-9"
            onClick={() => setListOpen(true)}
          >
            <ListOrdered />
            {t("students")}
          </Button>
          {fullscreen !== "none" && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={t(
                fullscreen === "on" ? "exitFullscreen" : "fullscreen"
              )}
              title={t(fullscreen === "on" ? "exitFullscreen" : "fullscreen")}
              onClick={() =>
                void (fullscreen === "on"
                  ? document.exitFullscreen()
                  : document.documentElement.requestFullscreen()
                ).catch(() => {})
              }
            >
              {fullscreen === "on" ? (
                <Minimize className="size-5" />
              ) : (
                <Maximize className="size-5" />
              )}
            </Button>
          )}
        </div>
      </header>

      {current ? (
        <CouncilStudent
          key={current.id}
          student={current}
          room={room}
          position={index + 1}
          remarkLang={remarkLang}
          form={
            drafts[current.id] ??
            toForm(current, recordOf(current), remarkLang)
          }
          setForm={(change) =>
            setDrafts((all) => ({
              ...all,
              [current.id]: change(
                all[current.id] ??
                  toForm(current, recordOf(current), remarkLang)
              ),
            }))
          }
          status={
            failed[current.id]
              ? "failed"
              : drafts[current.id]
                ? "draft"
                : isDone(current)
                  ? "done"
                  : "new"
          }
          onSave={(form) => void save(current, form)}
          navigation={
            <>
              <Button
                variant="outline"
                size="icon"
                className="size-11"
                disabled={!previousId}
                aria-label={t("previous")}
                title={t("previous")}
                onClick={() => previousId && goTo(previousId)}
              >
                <ArrowLeft className="size-5" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="size-11"
                aria-label={t("next")}
                title={t("next")}
                onClick={() => goTo(nextId ?? null)}
              >
                <ArrowRight className="size-5" />
              </Button>
            </>
          }
        />
      ) : (
        <CouncilSummary
          className={className}
          term={term}
          room={room}
          records={new Map(room.students.map((s) => [s.id, recordOf(s)]))}
          onOpen={goTo}
          onClose={close}
        />
      )}

      <Dialog open={listOpen} onOpenChange={setListOpen}>
        <DialogContent className="flex max-h-[85dvh] flex-col sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>{t("students")}</DialogTitle>
            <DialogDescription>
              {t("decided", { done, total: room.students.length })}
            </DialogDescription>
          </DialogHeader>
          <div role="group" aria-label={t("order")} className="flex gap-2">
            {[false, true].map((merit) => (
              <Button
                key={String(merit)}
                size="sm"
                variant={byMerit === merit ? "default" : "outline"}
                aria-pressed={byMerit === merit}
                onClick={() => setByMerit(merit)}
              >
                {t(merit ? "byMerit" : "byName")}
              </Button>
            ))}
          </div>
          <ul className="-mx-2 grid min-h-0 gap-1 overflow-y-auto px-2 sm:grid-cols-2 lg:grid-cols-3">
            {students.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  aria-current={s.id === currentId ? "true" : undefined}
                  onClick={() => {
                    goTo(s.id);
                    setListOpen(false);
                  }}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl p-2 text-left text-sm outline-none transition-colors hover:bg-brand-soft focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    s.id === currentId && "bg-brand-soft"
                  )}
                >
                  <StudentFace
                    student={s}
                    className="size-10 rounded-full text-xs"
                  />
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block truncate font-semibold">
                      {s.lastName} {s.firstName}
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {mark(s.average)}
                      {drafts[s.id] && ` · ${t("status.draft")}`}
                    </span>
                  </span>
                  {isDone(s) && !drafts[s.id] && (
                    <Check
                      role="img"
                      aria-label={t("status.done")}
                      className="size-5 shrink-0 text-success"
                    />
                  )}
                </button>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}
