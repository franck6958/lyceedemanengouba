"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { displayNameSchema, MAX_DISPLAY_NAME } from "@/lib/validation/account";
import { saveDisplayName } from "./actions";

export function DisplayNameForm({
  value,
  fallback,
}: {
  value: string;
  /** Shown while no name is chosen. */
  fallback: string;
}) {
  const t = useTranslations("account");
  const [name, setName] = useState(value);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const save = () => {
    const parsed = displayNameSchema.safeParse(name);
    if (!parsed.success) return setError(t("displayName.invalid"));
    setError(null);
    startTransition(async () => {
      const result = await saveDisplayName(parsed.data).catch(() => ({
        error: "unknown" as const,
      }));
      if ("error" in result) return setError(t("displayName.error"));
      setName(parsed.data);
      toast.success(t("displayName.saved"));
    });
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="flex flex-col gap-1.5"
    >
      <Label htmlFor="displayName">{t("displayName.label")}</Label>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Input
          id="displayName"
          autoComplete="name"
          maxLength={MAX_DISPLAY_NAME}
          placeholder={fallback}
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={!!error}
          aria-describedby="displayName-help"
        />
        <Button
          type="submit"
          disabled={isPending || name.trim() === value}
          className="max-sm:self-start"
        >
          {isPending ? t("displayName.saving") : t("displayName.save")}
        </Button>
      </div>
      <p
        id="displayName-help"
        role={error ? "alert" : undefined}
        className={
          error ? "text-sm text-destructive" : "text-xs text-muted-foreground"
        }
      >
        {error ?? t("displayName.hint")}
      </p>
    </form>
  );
}
