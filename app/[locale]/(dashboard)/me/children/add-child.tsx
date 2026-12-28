"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAttempt } from "@/components/use-attempt";
import { addChild } from "@/lib/access-code-actions";

const ERRORS = ["code", "used", "already_linked", "no_record"] as const;

/** Links another child with the parent code on their coupon. */
export function AddChild() {
  const t = useTranslations("accessCodes.addChild");
  const [error, setError] = useState<string | null>(null);
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setError(null);
    startTransition(async () => {
      const result = await attempt(addChild({
        matricule: String(data.get("matricule")),
        code: String(data.get("code")),
      }));
      if (result === null) return;
      if ("error" in result) {
        setError(t(`errors.${ERRORS.find((e) => e === result.error) ?? "code"}`));
      } else {
        form.reset();
        toast.success(t("done"));
      }
    });
  };

  return (
    <section className="rounded-2xl border bg-card p-4 shadow-sm sm:p-6">
      <h2 className="font-bold">{t("title")}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{t("text")}</p>
      <form
        onSubmit={submit}
        className="mt-4 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      >
        <div className="grid gap-2">
          <Label htmlFor="add-matricule">{t("matricule")}</Label>
          <Input id="add-matricule" name="matricule" required maxLength={40} autoComplete="off" />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="add-code">{t("code")}</Label>
          <Input
            id="add-code"
            name="code"
            required
            maxLength={20}
            autoComplete="off"
            autoCapitalize="characters"
            placeholder="XXXX-XXXX"
          />
        </div>
        <Button type="submit" disabled={isPending}>
          <UserPlus aria-hidden />
          {t("submit")}
        </Button>
      </form>
      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
