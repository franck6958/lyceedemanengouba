"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Check, Clock, LoaderCircle, Save, ScanLine, X } from "lucide-react";
import { initialsOf, RowTile } from "@/components/row-tile";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { saveAbsences } from "../../actions";

type StudentRow = {
  id: string;
  name: string;
  absent: boolean;
  late: boolean;
  justified: boolean;
  justification: string;
  /** When the student passed the gate; null when it was not in use. */
  gate: string | null;
  /** Absent from the lesson called before this one. */
  missedBefore: boolean;
  parents: { id: string; name: string; hasAccount: boolean }[];
};

const sameEntry = (a: StudentRow, b: StudentRow) =>
  a.absent === b.absent &&
  a.late === b.late &&
  (!a.absent ||
    (a.justified === b.justified && a.justification === b.justification));

const STATUSES = [
  { id: "present", icon: Check, tone: "bg-success/10 text-success" },
  { id: "late", icon: Clock, tone: "bg-warning/10 text-warning" },
  { id: "absent", icon: X, tone: "bg-destructive/10 text-destructive" },
] as const;

const statusOf = (s: StudentRow) =>
  s.absent ? "absent" : s.late ? "late" : "present";

export function AttendanceGrid({
  classId,
  date,
  lesson,
  subjects,
  proposedSubjectId,
  done,
  recorded,
  initialStudents,
}: {
  classId: string;
  date: string;
  /** Left out when the day has a single roll call. */
  lesson?: {
    startTime: string;
    /** Who should give it, when that is someone else. */
    teacher: string | null;
    teacherAbsent: boolean;
  };
  /** The teacher's subjects in this class; empty for other staff. */
  subjects: { id: string; name: string }[];
  proposedSubjectId: string | null;
  /** A roll call exists for that day, even if some students are missing. */
  done: boolean;
  /** Every student already has a saved status for that day. */
  recorded: boolean;
  initialStudents: StudentRow[];
}) {
  const t = useTranslations("discipline");
  const [students, setStudents] = useState(initialStudents);
  const [saved, setSaved] = useState(recorded ? initialStudents : null);
  const [subjectId, setSubjectId] = useState(proposedSubjectId ?? "");
  const [teacherAbsent, setTeacherAbsent] = useState(
    lesson?.teacherAbsent ?? false
  );
  const [savedTeacherAbsent, setSavedTeacherAbsent] = useState(teacherAbsent);
  const tColumns = useTranslations("columns");
  const [isPending, startTransition] = useTransition();

  const update = (id: string, patch: Partial<StudentRow>) => {
    setStudents((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...patch } : s))
    );
  };

  const half = Math.ceil(students.length / 2);
  const absent = students.filter((s) => s.absent).length;
  const late = students.filter((s) => s.late).length;
  const unsaved =
    !saved ||
    teacherAbsent !== savedTeacherAbsent ||
    students.some((s, i) => !sameEntry(s, saved[i]));

  const handleSave = () => {
    if (subjects.length > 0 && !subjectId) {
      toast.error(t("errors.subject"));
      document.getElementById("roll-call-subject")?.focus();
      return;
    }
    startTransition(async () => {
      const result = await saveAbsences({
        class_id: classId,
        date,
        subject_id: subjectId || undefined,
        at: lesson?.startTime,
        teacher_absent: teacherAbsent,
        entries: students.map((s) => ({
          student_id: s.id,
          absent: s.absent,
          late: s.late,
          justified: s.justified,
          justification: s.justification || undefined,
        })),
        // Without network, the roll call stays on the page.
      }).catch(() => ({ error: "unknown" as const }));
      if ("error" in result) {
        toast.error(t(`errors.${result.error}`));
        return;
      }
      setSaved(students);
      setSavedTeacherAbsent(teacherAbsent);
      toast.success(t("saved", { count: result.notifiedParents }));
    });
  };

  if (students.length === 0) {
    return (
      <p className="rounded-2xl border bg-card px-6 py-10 text-center text-sm text-muted-foreground shadow-sm">
        {t("noStudent")}
      </p>
    );
  }

  return (
    <>
      {subjects.length > 1 && (
        <div className="flex flex-col gap-2 rounded-2xl border bg-card p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <Label htmlFor="roll-call-subject">{t("subject")}</Label>
          <Select value={subjectId} onValueChange={setSubjectId}>
            <SelectTrigger id="roll-call-subject" className="w-full sm:w-64">
              <SelectValue placeholder={t("chooseSubject")} />
            </SelectTrigger>
            <SelectContent>
              {subjects.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {lesson?.teacher && (
        <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border bg-card p-4 text-sm font-medium shadow-sm sm:px-5">
          <Checkbox
            checked={teacherAbsent}
            onCheckedChange={(checked) => setTeacherAbsent(checked === true)}
          />
          {t("teacherAbsent", { name: lesson.teacher })}
        </label>
      )}
      <div className="@container rounded-2xl border bg-card p-2 shadow-sm">
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-[0.875rem] bg-table-head px-3 py-2 text-[0.8rem] font-semibold text-table-head-foreground">
          <span>{tColumns("student")}</span>
          {/* What the signs of the buttons mean; each button also says it. */}
          <span aria-hidden className="flex flex-wrap gap-x-3 gap-y-1">
            {STATUSES.map(({ id, icon: Icon }) => (
              <span key={id} className="flex items-center gap-1">
                <Icon className="size-4" />
                {t(`status.${id}`)}
              </span>
            ))}
          </span>
        </div>
        {/* Two lists rather than a grid: a reason that opens on one side does
            not move the other. */}
        <div className="grid @3xl:grid-cols-2 @3xl:gap-x-4">
          {[students.slice(0, half), students.slice(half)].map((part, side) => (
            <ol
              key={side}
              className={cn(
                "divide-y",
                side === 1 && "border-t @3xl:border-t-0"
              )}
            >
              {part.map((s, i) => (
                <li
                  key={s.id}
                  className={cn(
                    "px-2 py-1.5",
                    s.absent && "bg-destructive/5",
                    s.late && "bg-warning/5"
                  )}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-5 shrink-0 text-end text-xs text-muted-foreground tabular-nums">
                      {side * half + i + 1}
                    </span>
                    <RowTile
                      tone={s.absent ? "red" : s.late ? "amber" : "teal"}
                      className="size-9 rounded-xl text-xs max-sm:hidden"
                    >
                      {initialsOf(s.name)}
                    </RowTile>
                    <div className="min-w-0 flex-1">
                      <p
                        id={`name-${s.id}`}
                        className="text-sm leading-tight font-semibold wrap-break-word"
                      >
                        {s.name}
                      </p>
                      {s.gate && (
                        <p
                          className={cn(
                            "flex items-center gap-1 text-xs font-medium",
                            s.gate === "missed" ? "text-warning" : "text-success"
                          )}
                        >
                          <ScanLine aria-hidden className="size-3.5" />
                          {s.gate === "missed"
                            ? t("gateMissed")
                            : t("gatePassed", { time: s.gate })}
                        </p>
                      )}
                      {s.missedBefore && (
                        <p className="text-xs font-medium text-warning">
                          {t("missedBefore")}
                        </p>
                      )}
                      {s.parents.length === 0 ? (
                        <p className="text-xs font-medium text-destructive">
                          {t("noParent")}
                        </p>
                      ) : (
                        <p className="text-xs wrap-break-word text-muted-foreground">
                          {s.parents
                            .map((p) =>
                              p.hasAccount
                                ? p.name
                                : t("withoutAccount", { name: p.name })
                            )
                            .join(" · ")}
                        </p>
                      )}
                    </div>
                    <div
                      role="radiogroup"
                      aria-labelledby={`name-${s.id}`}
                      className="flex shrink-0 rounded-xl border bg-card p-0.5"
                    >
                      {STATUSES.map(({ id: status, icon: Icon, tone }) => {
                        const checked = statusOf(s) === status;
                        return (
                          <label
                            key={status}
                            title={t(`status.${status}`)}
                            className={cn(
                              "relative grid size-10 cursor-pointer place-items-center rounded-[0.625rem] text-muted-foreground transition-colors hover:text-foreground has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50",
                              checked && tone
                            )}
                          >
                            <input
                              type="radio"
                              name={`status-${s.id}`}
                              checked={checked}
                              onChange={() =>
                                update(s.id, {
                                  absent: status === "absent",
                                  late: status === "late",
                                })
                              }
                              className="sr-only"
                            />
                            <Icon aria-hidden className="size-5" />
                            <span className="sr-only">
                              {t(`status.${status}`)}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                  {s.absent && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 sm:ps-7">
                      <label className="flex min-h-10 shrink-0 cursor-pointer items-center gap-2 text-sm font-medium">
                        <Checkbox
                          checked={s.justified}
                          onCheckedChange={(checked) =>
                            update(s.id, { justified: checked === true })
                          }
                        />
                        {t("justified")}
                      </label>
                      <Input
                        value={s.justification}
                        onChange={(e) =>
                          update(s.id, { justification: e.target.value })
                        }
                        aria-label={t("reasonOf", { name: s.name })}
                        placeholder={t("reason")}
                        className="min-w-40 flex-1"
                      />
                    </div>
                  )}
                </li>
              ))}
            </ol>
          ))}
        </div>
      </div>

      <div className="sticky bottom-28 z-20 flex items-center justify-between gap-3 rounded-2xl border bg-card p-2 ps-4 shadow-lg lg:bottom-4">
        <div className="min-w-0 text-sm">
          <p className="font-bold">
            {t("summary", { present: students.length - absent, absent, late })}
          </p>
          <p
            role="status"
            className={cn(
              "text-xs",
              unsaved ? "text-warning" : "text-muted-foreground"
            )}
          >
            {t(
              !saved
                ? done
                  ? "incomplete"
                  : "notSaved"
                : unsaved
                  ? "unsaved"
                  : "upToDate"
            )}
          </p>
        </div>
        <Button onClick={handleSave} disabled={isPending || !unsaved}>
          {isPending ? <LoaderCircle className="animate-spin" /> : <Save />}
          {t("save")}
        </Button>
      </div>
    </>
  );
}
