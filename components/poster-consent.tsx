"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { Check, Trophy, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAttempt } from "@/components/use-attempt";
import { setPosterConsent } from "@/lib/poster-consent-actions";

/** Asks a parent whether their child may appear on the roll of honour. */
export function PosterConsent({
  studentId,
  consent,
}: {
  studentId: string;
  consent: boolean | null;
}) {
  const t = useTranslations("honourRoll");
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const answer = (value: boolean) =>
    startTransition(async () => {
      const result = await attempt(setPosterConsent(studentId, value));
      if (result === null) return;
      if ("error" in result) toast.error(t("error"));
      else toast.success(t(value ? "accepted" : "refused"));
    });

  return (
    <section className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl bg-muted/60 px-4 py-3.5">
      <Trophy aria-hidden className="size-5 shrink-0 text-gold" />
      <div className="min-w-0 flex-1 basis-44">
        <h3 className="text-sm font-bold">{t("consentTitle")}</h3>
        <p className="text-sm text-muted-foreground">
          {t(
            consent === null
              ? "consentAsk"
              : consent
                ? "consentGiven"
                : "consentRefused"
          )}
        </p>
      </div>
      <div className="flex gap-2">
        {consent !== true && (
          <Button size="sm" disabled={isPending} onClick={() => answer(true)}>
            <Check />
            {t("accept")}
          </Button>
        )}
        {consent !== false && (
          <Button
            size="sm"
            variant="outline"
            disabled={isPending}
            onClick={() => answer(false)}
          >
            <X />
            {t(consent ? "withdraw" : "refuse")}
          </Button>
        )}
      </div>
    </section>
  );
}
