"use client";

import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Award,
  Check,
  Minus,
  RefreshCw,
  TriangleAlert,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { RingGauge } from "@/components/ring-gauge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCouncilDecisions } from "@/components/council-decisions";
import { REMARK_MAX_LENGTH, type RemarkLang } from "@/lib/council-messages";
import type { CouncilRoomData, RoomStudent } from "@/lib/council-room";
import { YEAR_DECISIONS, type CouncilField } from "@/lib/report-card-fields";
import { cn } from "@/lib/utils";
import { StudentFace, type RoomForm } from "./council-room";
import { ProgressChart, SubjectBars, useMark } from "./council-charts";

/** From the highest reward to the heaviest sanction. */
export const DECISION_KINDS: { reward: boolean; fields: CouncilField[] }[] = [
  {
    reward: true,
    fields: ["congratulations", "honourRoll", "encouragements"],
  },
  { reward: false, fields: ["conductWarning", "conductBlame", "workBlame"] },
];

export function CouncilStudent({
  student,
  room,
  position,
  remarkLang,
  form,
  setForm,
  status,
  onSave,
  navigation,
}: {
  student: RoomStudent;
  room: CouncilRoomData;
  position: number;
  remarkLang: RemarkLang;
  form: RoomForm;
  setForm: (change: (form: RoomForm) => RoomForm) => void;
  status: "new" | "draft" | "done" | "failed";
  onSave: (form: RoomForm) => void;
  navigation: React.ReactNode;
}) {
  const t = useTranslations("council");
  const tCard = useTranslations("reportCard");
  const mark = useMark();
  const { isGenerated, canRegenerate, notices, toggleDecision, regenerate } =
    useCouncilDecisions({
      form,
      setForm,
      results: student.results,
      lang: remarkLang,
    });

  // Compared as they are shown, to the hundredth.
  const change =
    student.average !== null && student.previousAverage !== null
      ? Math.round(student.average * 100) / 100 -
        Math.round(student.previousAverage * 100) / 100
      : null;
  const trend = change === null ? 0 : Math.sign(Math.round(change * 100));
  const TrendIcon =
    trend > 0 ? ArrowUpRight : trend < 0 ? ArrowDownRight : Minus;
  const { conduct } = student;
  const unjustified = (count: number) =>
    count > 0 ? t("unjustified", { count }) : null;
  const facts: { label: string; value: string; detail?: string | null }[] = [
    { label: t("classAverage"), value: mark(room.classAverage) },
    ...(room.isLastTerm
      ? [{ label: t("yearAverage"), value: mark(student.yearAverage) }]
      : []),
    // The hours typed for the term; otherwise the days of the register.
    conduct.absenceHours !== null || conduct.unjustifiedHours !== null
      ? {
          label: t("absencesTerm"),
          value: t("hours", { count: conduct.absenceHours ?? 0 }),
          detail: unjustified(conduct.unjustifiedHours ?? 0),
        }
      : {
          label: t("absencesYear"),
          value: t("days", { count: student.absences.days }),
          detail: unjustified(student.absences.unjustifiedDays),
        },
    {
      label: t(student.lates.inTerm ? "latesTerm" : "latesYear"),
      value: String(student.lates.count),
    },
    { label: t("sanctionsYear"), value: String(student.sanctions) },
  ];
  const ticked = DECISION_KINDS.flatMap(({ reward, fields }) =>
    fields
      .filter((field) => form.council[field])
      .map((field) => ({ field, reward }))
  );

  return (
    <main className="grid flex-1 gap-4 p-3 sm:p-4 lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_minmax(22rem,27rem)] xl:gap-5 xl:p-5">
      <div className="flex min-w-0 flex-col gap-4 lg:min-h-0 lg:overflow-y-auto xl:gap-5">
        <section className="animate-in-up relative shrink-0 overflow-hidden rounded-3xl bg-hero p-5 text-white shadow-md sm:p-6">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-5">
            <StudentFace
              student={student}
              className="size-24 rounded-3xl text-3xl ring-4 ring-white/25 sm:size-32"
            />
            <div className="min-w-0 flex-1 basis-52">
              <p className="text-sm text-white/75">
                {t("position", {
                  n: position,
                  total: room.students.length,
                })}{" "}
                · {student.matricule}
              </p>
              <h2 className="mt-0.5 text-2xl font-bold tracking-tight wrap-break-word sm:text-3xl lg:text-2xl xl:text-[1.7rem] xl:leading-tight 2xl:text-4xl">
                {student.lastName} {student.firstName}
              </h2>
              <div
                aria-live="polite"
                className="mt-3 flex flex-wrap gap-2 sm:min-h-8"
              >
                {ticked.map(({ field, reward }) => (
                  <span
                    key={field}
                    className={cn(
                      "preview-pop inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold",
                      reward
                        ? "bg-white text-[#34248a]"
                        : "bg-[#5b1030]/80 text-white ring-1 ring-white/40"
                    )}
                  >
                    {reward ? (
                      <Award aria-hidden className="size-4" />
                    ) : (
                      <TriangleAlert aria-hidden className="size-4" />
                    )}
                    {tCard(`fields.${field}`)}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-5 max-sm:w-full max-sm:justify-between">
              <div className="text-sm leading-tight">
                <p className="text-white/75">{t("rank")}</p>
                <p className="text-3xl font-bold tabular-nums">
                  {student.rank ?? "—"}
                  <span className="text-base font-medium text-white/75">
                    {" "}
                    / {room.classSize}
                  </span>
                </p>
                {change !== null && (
                  <p className="mt-2 max-w-28">
                    <span className="flex items-center gap-1 text-base font-bold tabular-nums">
                      <TrendIcon aria-hidden className="size-4" />
                      <bdi dir="ltr">
                        {trend > 0 ? "+" : ""}
                        {mark(change)}
                      </bdi>
                    </span>
                    <span className="text-xs text-white/75">
                      {t("sincePrevious")}
                    </span>
                  </p>
                )}
              </div>
              <RingGauge percent={((student.average ?? 0) / 20) * 100}>
                <span className="text-3xl font-bold tabular-nums">
                  {mark(student.average)}
                </span>
                <span className="text-xs text-white/75">/ 20</span>
              </RingGauge>
            </div>
          </div>
        </section>

        <div className="grid flex-1 gap-4 xl:grid-cols-2 xl:gap-5">
          <div className="flex min-w-0 flex-col gap-4 xl:gap-5">
            <section className="flex min-w-0 flex-1 flex-col rounded-2xl border bg-card p-4 shadow-sm sm:p-5 [&>figure]:flex-1">
              <ProgressChart student={student} classCurve={room.classCurve} />
            </section>
            <dl className="grid grid-cols-2 gap-3 xl:grid-flow-col xl:auto-cols-fr xl:grid-cols-none">
              {facts.map(({ label, value, detail }) => (
                <div
                  key={label}
                  className="min-w-0 rounded-2xl border bg-card px-3 py-3 shadow-sm 2xl:px-4"
                >
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="mt-0.5 text-lg font-bold tabular-nums">
                    {value}
                    {detail && (
                      <span className="block text-xs font-normal text-muted-foreground">
                        {detail}
                      </span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
          <section className="flex min-w-0 flex-col rounded-2xl border bg-card p-4 shadow-sm sm:p-5 [&>div]:flex-1">
            <SubjectBars student={student} classSubjects={room.classSubjects} />
          </section>
        </div>
      </div>

      <section className="flex min-w-0 flex-col rounded-2xl border bg-card shadow-sm lg:min-h-0 lg:overflow-hidden">
        <div className="flex flex-1 flex-col p-4 sm:p-5 lg:min-h-0 lg:overflow-y-auto">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold tracking-tight">
              {t("decisions")}
            </h2>
            {status !== "new" && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 text-xs font-semibold",
                  status === "done"
                    ? "text-success"
                    : status === "failed"
                      ? "text-destructive"
                      : "text-muted-foreground"
                )}
              >
                {status === "done" && <Check aria-hidden className="size-4" />}
                {t(`status.${status}`)}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {DECISION_KINDS.map(({ reward, fields }) => (
              <div key={String(reward)} className="flex flex-col gap-2">
                <p className="text-xs font-semibold text-muted-foreground">
                  {t(reward ? "rewards" : "sanctions")}
                </p>
                {fields.map((field) => (
                  <Label
                    key={field}
                    htmlFor={field}
                    className={cn(
                      "flex min-h-13 flex-1 items-center gap-2.5 rounded-xl border px-3 py-2 leading-tight font-semibold transition-colors",
                      !form.council[field]
                        ? "hover:bg-brand-soft"
                        : reward
                          ? "border-primary bg-brand-soft"
                          : "border-destructive/60 bg-destructive/10"
                    )}
                  >
                    <Checkbox
                      id={field}
                      checked={form.council[field]}
                      onCheckedChange={(checked) =>
                        void toggleDecision(field, checked === true)
                      }
                    />
                    {tCard(`fields.${field}`)}
                  </Label>
                ))}
              </div>
            ))}
          </div>
          {notices}

          {room.isLastTerm && (
            <div
              role="group"
              aria-label={tCard("yearDecision")}
              className="mt-4"
            >
              <p className="mb-2 text-xs font-semibold text-muted-foreground">
                {tCard("yearDecision")}
              </p>
              <div className="flex flex-wrap gap-2">
                {YEAR_DECISIONS.map((decision) => (
                  <Button
                    key={decision}
                    type="button"
                    size="sm"
                    variant={form.decision === decision ? "default" : "outline"}
                    aria-pressed={form.decision === decision}
                    // A second click takes the decision back.
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        decision: f.decision === decision ? null : decision,
                      }))
                    }
                  >
                    {tCard(`decisions.${decision}`)}
                  </Button>
                ))}
              </div>
            </div>
          )}

          <div className="mt-4 mb-2 flex items-center justify-between gap-2">
            <Label htmlFor="council-remark" className="font-bold">
              {t("remark")}
            </Label>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={!canRegenerate}
              onClick={() => void regenerate()}
            >
              <RefreshCw />
              {tCard("regenerate")}
            </Button>
          </div>
          <Textarea
            id="council-remark"
            aria-describedby="council-remark-origin"
            value={form.remark}
            maxLength={REMARK_MAX_LENGTH}
            onChange={(e) => {
              const remark = e.target.value;
              setForm((f) => ({ ...f, remark, keepRemark: false }));
            }}
            className="min-h-32 flex-1 resize-none text-base leading-relaxed md:text-base"
          />
          <p
            id="council-remark-origin"
            className="mt-2 text-xs text-muted-foreground"
          >
            {tCard(
              form.remark.trim() === ""
                ? "remarkEmpty"
                : isGenerated
                  ? "remarkGenerated"
                  : "remarkCustom"
            )}
          </p>
        </div>
        <div className="glass sticky bottom-0 flex items-center gap-2 rounded-b-2xl border-t p-3">
          {navigation}
          <Button size="lg" className="flex-1" onClick={() => onSave(form)}>
            {t(position === room.students.length ? "saveLast" : "saveNext")}
            <ArrowRight />
          </Button>
        </div>
      </section>
    </main>
  );
}
