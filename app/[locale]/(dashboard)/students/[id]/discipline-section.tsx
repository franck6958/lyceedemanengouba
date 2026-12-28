"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  sanctionSchema,
  type SanctionValues,
} from "@/lib/validation/discipline";
import { LateTerms } from "@/components/late-terms";
import { useAttempt } from "@/components/use-attempt";
import type { LateTotals } from "@/lib/lateness";
import { createSanction } from "../../discipline/actions";
import { Panel, PanelEmpty } from "./panel";

export type AbsenceItem = {
  id: string;
  date: Date;
  justified: boolean;
  justification: string | null;
};
export type SanctionItem = {
  id: string;
  type: string;
  reason: string;
  date: Date;
};

/** Enough to see the recent ones; the rest is one tap away. */
const SHOWN = 8;

export function DisciplineSection({
  studentId,
  absences,
  sanctions,
  lates,
  missedLessons,
  canManage,
}: {
  studentId: string;
  absences: AbsenceItem[];
  sanctions: SanctionItem[];
  lates: LateTotals;
  /** On days when the student attended other lessons. */
  missedLessons: {
    id: string;
    date: Date;
    hours: string;
    subject: string | null;
    justified: boolean;
  }[];
  canManage: boolean;
}) {
  const t = useTranslations("studentRecord");
  const tLife = useTranslations("portal.attendance");
  const format = useFormatter();
  const [showAll, setShowAll] = useState(false);
  // Calendar dates are stored at midnight UTC.
  const longDate = (date: Date) =>
    format.dateTime(date, { dateStyle: "long", timeZone: "UTC" });

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-6">
      <Panel title={tLife("absences")}>
        {absences.length === 0 ? (
          <PanelEmpty>{tLife("noAbsences")}</PanelEmpty>
        ) : (
          <>
            <ul className="flex flex-col divide-y">
              {(showAll ? absences : absences.slice(0, SHOWN)).map((a) => (
                <li
                  key={a.id}
                  className="flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{longDate(a.date)}</p>
                    {a.justification && (
                      <p className="mt-0.5 text-sm wrap-break-word text-muted-foreground">
                        {a.justification}
                      </p>
                    )}
                  </div>
                  <Badge
                    variant={a.justified ? "secondary" : "destructive"}
                    className="px-3 py-1"
                  >
                    {tLife(a.justified ? "justified" : "unjustified")}
                  </Badge>
                </li>
              ))}
            </ul>
            {!showAll && absences.length > SHOWN && (
              <Button
                variant="outline"
                className="mt-4 w-full"
                onClick={() => setShowAll(true)}
              >
                {t("showAll", { count: absences.length })}
              </Button>
            )}
          </>
        )}
      </Panel>
      {missedLessons.length > 0 && (
        <Panel title={t("missedLessons")}>
          <p className="mb-3 text-sm text-muted-foreground">
            {t("missedLessonsHint")}
          </p>
          <ul className="flex flex-col divide-y">
            {missedLessons.map((l) => (
              <li
                key={l.id}
                className="flex items-center justify-between gap-4 py-3 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{longDate(l.date)}</p>
                  <p className="text-sm wrap-break-word text-muted-foreground">
                    {[l.hours, l.subject].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <Badge
                  variant={l.justified ? "secondary" : "destructive"}
                  className="px-3 py-1"
                >
                  {tLife(l.justified ? "justified" : "unjustified")}
                </Badge>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      </div>

      <div className="flex min-w-0 flex-col gap-6">
        <Panel title={tLife("lates")}>
          {lates.total === 0 ? (
            <PanelEmpty>{tLife("noLates")}</PanelEmpty>
          ) : (
            <>
              <p className="font-semibold">
                {tLife("latesThisYear", { count: lates.total })}
              </p>
              {lates.terms ? (
                <div className="mt-3 border-t pt-3">
                  <LateTerms terms={lates.terms} />
                </div>
              ) : (
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {tLife("latesNoTerms")}
                </p>
              )}
            </>
          )}
        </Panel>
        <Panel
          title={tLife("sanctions")}
          action={canManage && <AddSanction studentId={studentId} />}
        >
          {sanctions.length === 0 ? (
            <PanelEmpty>{tLife("noSanctions")}</PanelEmpty>
          ) : (
            <ul className="flex flex-col divide-y">
              {sanctions.map((s) => (
                <li key={s.id} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                    <p className="font-semibold wrap-break-word">{s.type}</p>
                    <p className="text-sm text-muted-foreground">
                      {longDate(s.date)}
                    </p>
                  </div>
                  <p className="mt-0.5 text-sm wrap-break-word text-muted-foreground">
                    {s.reason}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

function AddSanction({ studentId }: { studentId: string }) {
  const t = useTranslations("studentRecord");
  const tLife = useTranslations("portal.attendance");
  const tStudents = useTranslations("students");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SanctionValues>({
    resolver: zodResolver(sanctionSchema),
    defaultValues: { student_id: studentId },
  });

  const onSubmit = (values: SanctionValues) =>
    startTransition(async () => {
      const result = await attempt(createSanction(values));
      if (result === null) return;
      if (result?.error) {
        toast.error(tStudents("actionError"));
        return;
      }
      toast.success(t("sanctionAdded"));
      reset({ student_id: studentId });
      setOpen(false);
    });

  const field = (
    name: "type" | "reason" | "date",
    label: string,
    props?: React.ComponentProps<"input">,
  ) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`sanction-${name}`}>{label}</Label>
      <Input
        id={`sanction-${name}`}
        aria-invalid={!!errors[name]}
        {...props}
        {...register(name)}
      />
      {errors[name] && (
        <p className="text-sm text-destructive">{tCommon("requiredField")}</p>
      )}
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Plus className="size-4" />
          {tCommon("add")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("newSanction")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
          {field("type", tLife("type"), {
            placeholder: t("sanctionPlaceholder"),
          })}
          {field("reason", tLife("reason"))}
          {field("date", tLife("date"), { type: "date" })}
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
