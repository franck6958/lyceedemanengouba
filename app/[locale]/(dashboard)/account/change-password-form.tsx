"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAttempt } from "@/components/use-attempt";
import {
  changePasswordSchema,
  type ChangePasswordValues,
} from "@/lib/validation/account";
import { changePassword } from "./actions";

export function ChangePasswordForm() {
  const t = useTranslations("account");
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
  });

  const messageFor = (err: string) => {
    if (err === "wrong_current") return t("errors.wrongCurrent");
    if (err === "same_password") return t("errors.same");
    return t("errors.generic");
  };

  const onSubmit = (values: ChangePasswordValues) => {
    setError(null);
    startTransition(async () => {
      const result = await attempt(changePassword(values));
      if (result === null) return;
      if (result?.error) {
        setError(messageFor(result.error));
      } else {
        toast.success(t("success"));
        reset();
      }
    });
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="currentPassword">{t("currentPassword")}</Label>
        <Input
          id="currentPassword"
          type="password"
          autoComplete="current-password"
          {...register("currentPassword")}
        />
        {errors.currentPassword && (
          <p className="text-sm text-destructive">{t("required")}</p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="newPassword">{t("newPassword")}</Label>
          <Input
            id="newPassword"
            type="password"
            autoComplete="new-password"
            {...register("newPassword")}
          />
          {errors.newPassword && (
            <p className="text-sm text-destructive">{t("passwordHint")}</p>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="confirmPassword">{t("confirmPassword")}</Label>
          <Input
            id="confirmPassword"
            type="password"
            autoComplete="new-password"
            {...register("confirmPassword")}
          />
          {errors.confirmPassword && (
            <p className="text-sm text-destructive">{t("errors.mismatch")}</p>
          )}
        </div>
      </div>

      <p className="text-xs text-muted-foreground">{t("passwordHint")}</p>

      {error && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <div>
        <Button type="submit" disabled={isPending}>
          {isPending ? t("saving") : t("submit")}
        </Button>
      </div>
    </form>
  );
}
