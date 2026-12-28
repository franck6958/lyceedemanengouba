"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Plus, School, Trash2, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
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
import { useAttempt } from "@/components/use-attempt";
import {
  feeScheduleSchema,
  type FeeScheduleValues,
} from "@/lib/validation/fees";
import { cn } from "@/lib/utils";
import { createFeeSchedule, deleteFeeSchedule } from "./actions";
import { ClassInstallmentDialog } from "./class-installment-dialog";
import { ClassTargetField, EVERY_CLASS, toTarget } from "./class-target";

type Class = { id: string; name: string };
type Schedule = {
  id: string;
  classId: string | null;
  category: string;
  amount: number;
};

/** The fees of the year: those everyone pays, then those of each class. */
export function FeeScheduleManager({
  schedules,
  classes,
  series,
  schoolYearId,
}: {
  schedules: Schedule[];
  classes: Class[];
  series: string[];
  schoolYearId: string;
}) {
  const t = useTranslations("fees");
  const format = useFormatter();
  const money = (n: number) => `${format.number(n)}\u00a0FCFA`;

  const shared = schedules.filter((s) => s.classId === null);
  const sharedTotal = shared.reduce((sum, s) => sum + s.amount, 0);
  const byClass = classes.map((c) => {
    const own = schedules.filter((s) => s.classId === c.id);
    return {
      ...c,
      own,
      total: sharedTotal + own.reduce((sum, s) => sum + s.amount, 0),
    };
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">
          {t("scheduleCount", { count: schedules.length })}
        </p>
        <div className="flex flex-wrap gap-2">
          <ClassInstallmentDialog
            classes={classes}
            series={series}
            schoolYearId={schoolYearId}
          />
          <NewScheduleDialog
            classes={classes}
            series={series}
            schoolYearId={schoolYearId}
          />
        </div>
      </div>

      {schedules.length === 0 ? (
        <p className="rounded-2xl border bg-card px-6 py-12 text-center text-sm text-muted-foreground shadow-sm">
          {t("noSchedules")}
        </p>
      ) : (
        <>
          {shared.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-sm font-bold tracking-tight">
                {t("sharedFees")}
              </h2>
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {shared.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center gap-3 rounded-2xl border bg-card p-4 shadow-sm"
                  >
                    <Tile icon={UsersRound} tone="chip-mint" />
                    <span className="min-w-0 flex-1 font-semibold wrap-break-word">
                      {s.category}
                    </span>
                    <span className="shrink-0 font-bold tabular-nums">
                      {money(s.amount)}
                    </span>
                    <DeleteFee fee={s} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="flex flex-col gap-3">
            <div>
              <h2 className="text-sm font-bold tracking-tight">
                {t("classFees")}
              </h2>
              {shared.length > 0 && (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t("classFeesHint")}
                </p>
              )}
            </div>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {byClass.map((c) => (
                <li
                  key={c.id}
                  className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm"
                >
                  <div className="flex items-center gap-3">
                    <Tile icon={School} tone="chip-lavender" />
                    <h3 className="min-w-0 flex-1 font-semibold wrap-break-word">
                      {c.name}
                    </h3>
                    <p className="shrink-0 text-end">
                      <span className="block text-xs text-muted-foreground">
                        {t("total")}
                      </span>
                      <span className="font-bold tabular-nums">
                        {money(c.total)}
                      </span>
                    </p>
                  </div>
                  {c.own.length === 0 ? (
                    <p className="border-t pt-3 text-sm text-muted-foreground">
                      {t("noClassFees")}
                    </p>
                  ) : (
                    <dl className="flex flex-col gap-1.5 border-t pt-3 text-sm">
                      {c.own.map((s) => (
                        <div key={s.id} className="flex items-center gap-2">
                          <dt className="min-w-0 flex-1 text-muted-foreground wrap-break-word">
                            {s.category}
                          </dt>
                          <dd className="shrink-0 font-medium tabular-nums">
                            {money(s.amount)}
                          </dd>
                          <dd>
                            <DeleteFee fee={s} />
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}

function Tile({ icon: Icon, tone }: { icon: typeof School; tone: string }) {
  return (
    <span
      aria-hidden
      className={cn("grid size-10 shrink-0 place-items-center rounded-xl", tone)}
    >
      <Icon className="size-5" />
    </span>
  );
}

/** For a fee entered by mistake. */
function DeleteFee({ fee }: { fee: Schedule }) {
  const t = useTranslations("fees");
  const tCommon = useTranslations("common");
  const format = useFormatter();
  const confirm = useConfirm();
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const remove = async () => {
    const ok = await confirm({
      title: `${tCommon("delete")} : ${fee.category} (${format.number(fee.amount)}\u00a0FCFA)`,
      description: t("deleteHint"),
      confirmLabel: tCommon("delete"),
      destructive: true,
    });
    if (!ok) return;
    startTransition(async () => {
      const result = await attempt(deleteFeeSchedule(fee.id));
      if (result === null) return;
      if ("error" in result) toast.error(t("error"));
    });
  };
  return (
    <Button
      variant="ghost"
      size="icon"
      disabled={isPending}
      onClick={remove}
      aria-label={`${tCommon("delete")} : ${fee.category}`}
      className="-my-2 shrink-0 text-destructive hover:text-destructive"
    >
      <Trash2 className="size-4" />
    </Button>
  );
}

function NewScheduleDialog({
  classes,
  series,
  schoolYearId,
}: {
  classes: Class[];
  series: string[];
  schoolYearId: string;
}) {
  const t = useTranslations("fees");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState(EVERY_CLASS);
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FeeScheduleValues>({
    resolver: zodResolver(feeScheduleSchema),
    defaultValues: { school_year_id: schoolYearId },
  });

  const onSubmit = (values: FeeScheduleValues) => {
    startTransition(async () => {
      const result = await attempt(createFeeSchedule({
        ...values,
        ...toTarget(target),
      }));
      if (result === null) return;
      if ("error" in result) {
        toast.error(t("error"));
        return;
      }
      toast.success(t("created"));
      reset({ school_year_id: schoolYearId });
      setTarget(EVERY_CLASS);
      setOpen(false);
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="size-4" />
          {t("addSchedule")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("newSchedule")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="category">{t("category")}</Label>
            <Input
              id="category"
              placeholder={t("categoryPlaceholder")}
              aria-invalid={!!errors.category}
              {...register("category")}
            />
            {errors.category && (
              <p className="text-sm text-destructive">
                {tCommon("requiredField")}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="amount">{t("amount")}</Label>
            <Input
              id="amount"
              type="number"
              inputMode="numeric"
              min={1}
              aria-invalid={!!errors.amount}
              {...register("amount", { valueAsNumber: true })}
            />
            {errors.amount && (
              <p className="text-sm text-destructive">
                {tCommon("requiredField")}
              </p>
            )}
          </div>
          <ClassTargetField
            id="fee-class"
            classes={classes}
            series={series}
            value={target}
            onChange={setTarget}
          />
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
