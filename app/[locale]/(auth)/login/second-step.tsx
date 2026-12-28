"use client";

import { useState, useTransition } from "react";
import { ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useAttempt } from "@/components/use-attempt";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { confirmGoogle } from "./actions";
import { ErrorBox, Field } from "./fields";

/** The code of the phone, or one of the recovery codes. */
export function SecondStepField(
  props: Pick<React.ComponentProps<"input">, "value" | "name" | "ref"> & {
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  }
) {
  const t = useTranslations("secondStep");
  const [recovery, setRecovery] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <Field
        {...props}
        // Drawn again: a phone keeps the keyboard a field was opened with.
        key={String(recovery)}
        id="second-step-code"
        icon={ShieldCheck}
        label={t(recovery ? "recoveryLabel" : "codeLabel")}
        hint={t(recovery ? "recoveryHint" : "codeHint")}
        inputMode={recovery ? "text" : "numeric"}
        autoComplete="one-time-code"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={40}
        autoFocus
      />
      <button
        type="button"
        onClick={() => setRecovery(!recovery)}
        className="self-start rounded-lg py-1.5 text-sm font-semibold text-brand-ink outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        {t(recovery ? "usePhone" : "useRecovery")}
      </button>
    </div>
  );
}

/** After Google, for an account that has the second step. */
export function VerifyPanel() {
  const t = useTranslations("secondStep");
  const tCommon = useTranslations("common");
  const attempt = useAttempt();
  const [code, setCode] = useState("");
  const [error, setError] = useState<"wrong_code" | "expired" | null>(null);
  const [isPending, startTransition] = useTransition();
  return (
    <form
      className="flex w-full flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        startTransition(async () => {
          const result = await attempt(confirmGoogle(code));
          if (result?.error) setError(result.error);
        });
      }}
    >
      <div className="flex flex-col gap-2">
        <h2 className="text-[1.75rem] font-bold leading-tight tracking-[-0.03em]">
          {t("title")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("askText")}</p>
      </div>
      <SecondStepField value={code} onChange={(e) => setCode(e.target.value)} />
      {error && <ErrorBox>{t(`errors.${error}`)}</ErrorBox>}
      <Button type="submit" size="lg" className="h-13 text-base" disabled={isPending || !code.trim()}>
        {isPending ? tCommon("loading") : t("confirm")}
      </Button>
      <Link href="/login" className="self-center py-1.5 text-sm font-semibold text-brand-ink">
        {t("back")}
      </Link>
    </form>
  );
}
