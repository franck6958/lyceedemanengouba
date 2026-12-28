"use client";

import { useState, useTransition } from "react";
import { Copy, Smartphone } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAttempt } from "@/components/use-attempt";
import {
  confirmSecondFactor,
  removeSecondFactor,
  startSecondFactor,
} from "./second-factor-actions";

type Setup = { key: string; url: string; qr: { path: string; size: number } };

/** Turns the second step of the sign-in on or off. */
export function SecondFactor({ on, left }: { on: boolean; left: number }) {
  const t = useTranslations("secondStep");
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [setup, setSetup] = useState<Setup | null>(null);
  const [recovery, setRecovery] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setOpen(false);
    setPassword("");
    setCode("");
    setSetup(null);
    setError(null);
  };
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t("copied"));
    } catch {
      toast.error(t("notCopied"));
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      if (on) {
        const result = await attempt(removeSecondFactor(password, code));
        if (result === null) return;
        if ("error" in result && result.error) return setError(result.error);
        toast.success(t("removed"));
        return close();
      }
      if (!setup) {
        const result = await attempt(startSecondFactor(password));
        if (result === null) return;
        if (!result.key) return setError(result.error ?? "generic");
        return setSetup(result);
      }
      const result = await attempt(confirmSecondFactor(password, code));
      if (result === null) return;
      if (!result.recovery) return setError(result.error ?? "generic");
      close();
      setRecovery(result.recovery);
    });
  };

  if (recovery) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm font-semibold">{t("recoveryTitle")}</p>
        <p className="text-sm text-muted-foreground">{t("recoveryText")}</p>
        <ul dir="ltr" className="grid grid-cols-2 gap-2 rounded-xl bg-muted p-4 font-mono text-sm max-[22rem]:grid-cols-1">
          {recovery.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => void copy(recovery.join("\n"))}>
            <Copy aria-hidden />
            {t("copy")}
          </Button>
          <Button type="button" onClick={() => setRecovery(null)}>
            {t("saved")}
          </Button>
        </div>
      </div>
    );
  }

  if (!open) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm font-semibold">{t(on ? "isOn" : "isOff")}</p>
        {on && (
          <p className={left < 3 ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
            {t("left", { count: left })}
          </p>
        )}
        <div>
          <Button type="button" variant={on ? "outline" : "default"} onClick={() => setOpen(true)}>
            {t(on ? "turnOff" : "turnOn")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {setup && !on ? (
        <>
          <ol className="flex list-decimal flex-col gap-1.5 ps-5 text-sm">
            <li>{t("step1")}</li>
            <li>{t("step2")}</li>
            <li>{t("step3")}</li>
          </ol>
          <svg
            viewBox={`0 0 ${setup.qr.size} ${setup.qr.size}`}
            role="img"
            aria-label={t("qrLabel")}
            className="size-48 self-center rounded-xl border bg-white"
          >
            <path d={setup.qr.path} fill="#000" />
          </svg>
          <Button asChild variant="outline" className="md:hidden">
            <a href={setup.url}>
              <Smartphone aria-hidden />
              {t("openApp")}
            </a>
          </Button>
          <div className="flex flex-col gap-1.5">
            <p className="text-xs text-muted-foreground">{t("keyLabel")}</p>
            <div className="flex items-center gap-2">
              <code dir="ltr" className="min-w-0 flex-1 rounded-lg bg-muted px-3 py-2 text-sm break-all">
                {setup.key.match(/.{4}/g)!.join(" ")}
              </code>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={t("copy")}
                onClick={() => void copy(setup.key)}
              >
                <Copy aria-hidden />
              </Button>
            </div>
          </div>
        </>
      ) : (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="second-factor-password">{t("password")}</Label>
          <Input
            id="second-factor-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
      )}
      {(setup || on) && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="second-factor-code">{t(on ? "anyCode" : "codeLabel")}</Label>
          <Input
            id="second-factor-code"
            inputMode={on ? "text" : "numeric"}
            autoComplete="one-time-code"
            autoCapitalize="none"
            maxLength={40}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {t(
            error === "wrong_password" || error === "wrong_code" || error === "locked"
              ? `errors.${error}`
              : "errors.generic"
          )}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant={on ? "destructive" : "default"} disabled={isPending || !password || ((on || !!setup) && !code.trim())}>
          {t(on ? "turnOff" : setup ? "confirm" : "continue")}
        </Button>
        <Button type="button" variant="ghost" onClick={close}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
