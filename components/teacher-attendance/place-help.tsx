"use client";

import { CircleHelp, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const STEPS = ["outside", "phone", "radius", "tap", "read"] as const;
const CHECKS = ["numbers", "map", "again"] as const;
const PROBLEMS = ["vague", "failed"] as const;

/** How to save the location of the school, step by step. */
export function PlaceHelp() {
  const t = useTranslations("teacherAttendance.settings.placeHelp");
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">
          <CircleHelp />
          {t("open")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader className="pe-6 text-start">
          <DialogTitle className="leading-snug">{t("title")}</DialogTitle>
          <DialogDescription>{t("intro")}</DialogDescription>
        </DialogHeader>

        <p className="flex gap-3 rounded-xl bg-warning/10 p-3 text-sm">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
          {t("warning")}
        </p>

        <ol className="flex flex-col gap-3">
          {STEPS.map((step, i) => (
            <li key={step} className="flex gap-3">
              <span
                aria-hidden
                className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-bold text-brand-ink"
              >
                {i + 1}
              </span>
              <div className="min-w-0">
                <p className="font-semibold">{t(`steps.${step}.title`)}</p>
                <p className="text-sm text-muted-foreground">{t(`steps.${step}.text`)}</p>
              </div>
            </li>
          ))}
        </ol>

        <section className="border-t pt-4">
          <h3 className="font-bold">{t("check")}</h3>
          <ul className="mt-2 flex list-disc flex-col gap-1.5 ps-5 text-sm">
            {CHECKS.map((c) => (
              <li key={c}>{t(`checks.${c}`)}</li>
            ))}
          </ul>
        </section>

        <section className="border-t pt-4">
          <h3 className="font-bold">{t("problem")}</h3>
          <dl className="mt-2 flex flex-col gap-3 text-sm">
            {PROBLEMS.map((p) => (
              <div key={p}>
                <dt className="font-semibold">{t(`problems.${p}.title`)}</dt>
                <dd className="text-muted-foreground">{t(`problems.${p}.text`)}</dd>
              </div>
            ))}
          </dl>
        </section>

        <DialogFooter>
          <DialogClose asChild>
            <Button>{t("close")}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
