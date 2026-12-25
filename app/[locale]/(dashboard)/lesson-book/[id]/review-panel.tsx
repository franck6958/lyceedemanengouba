"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Check, Stamp, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "@/i18n/navigation";
import type { SessionDetail } from "@/lib/lesson-sessions";
import { decideCorrection, returnSession, visaSessions } from "../actions";
import { Changes } from "./session-view";

/** A remark, then one of two answers; the second needs the remark. */
function Decision({
  title,
  text,
  label,
  yes,
  no,
  back,
  children,
}: {
  title: string;
  text: string;
  label: string;
  yes: {
    label: string;
    icon: React.ReactNode;
    done: string;
    run: (remark: string) => Promise<object>;
  };
  no: {
    label: string;
    icon: React.ReactNode;
    done: string;
    run: (remark: string) => Promise<object>;
  };
  back: string;
  children?: React.ReactNode;
}) {
  const t = useTranslations("lessonBook");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [remark, setRemark] = useState("");
  const [missing, setMissing] = useState(false);

  const answer = (choice: typeof yes, needsRemark: boolean) => {
    if (needsRemark && !remark.trim()) {
      setMissing(true);
      document.getElementById("review_remark")?.focus();
      return;
    }
    startTransition(async () => {
      const result = await choice.run(remark);
      if ("error" in result) {
        toast.error(t("errors.conflict"));
        router.refresh();
        return;
      }
      toast.success(choice.done);
      router.push(back);
    });
  };

  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5 shadow-sm">
      <div>
        <h2 className="font-bold">{title}</h2>
        <p className="text-sm text-muted-foreground">{text}</p>
      </div>
      {children}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="review_remark">{label}</Label>
        <Textarea
          id="review_remark"
          maxLength={500}
          value={remark}
          aria-invalid={missing}
          aria-describedby={missing ? "review_missing" : undefined}
          onChange={(e) => {
            setRemark(e.target.value);
            setMissing(false);
          }}
        />
        {missing && (
          <p id="review_missing" className="text-sm text-destructive">
            {t("errors.remark")}
          </p>
        )}
      </div>
      <Button disabled={isPending} onClick={() => answer(yes, false)}>
        {yes.icon}
        {yes.label}
      </Button>
      <Button
        variant="outline"
        disabled={isPending}
        onClick={() => answer(no, true)}
      >
        {no.icon}
        {no.label}
      </Button>
    </section>
  );
}

export function VisaPanel({ id, version }: { id: string; version: number }) {
  const t = useTranslations("lessonBook");
  return (
    <Decision
      title={t("visaPanel")}
      text={t("visaText")}
      label={t("remark")}
      back="/lesson-book"
      yes={{
        label: t("visaOne"),
        icon: <Stamp />,
        done: t("visaDone", { count: 1 }),
        run: (remark) => visaSessions([{ id, version }], remark),
      }}
      no={{
        label: t("return"),
        icon: <Undo2 />,
        done: t("returnedDone"),
        run: (remark) => returnSession(id, version, remark),
      }}
    />
  );
}

export function CorrectionPanel({
  correction: c,
}: {
  correction: SessionDetail["corrections"][number];
}) {
  const t = useTranslations("lessonBook");
  return (
    <Decision
      title={t("correctionPanel")}
      text={t("reasonIs", { reason: c.reason })}
      label={t("reply")}
      back="/lesson-book?view=corrections"
      yes={{
        label: t("accept"),
        icon: <Check />,
        done: t("acceptedDone"),
        run: (reply) => decideCorrection(c.id, true, reply),
      }}
      no={{
        label: t("refuse"),
        icon: <X />,
        done: t("refusedDone"),
        run: (reply) => decideCorrection(c.id, false, reply),
      }}
    >
      <Changes before={c.before} after={c.after} />
    </Decision>
  );
}
