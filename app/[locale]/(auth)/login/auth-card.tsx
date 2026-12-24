"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { ArrowRight, Mail } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { loginSchema, type LoginValues } from "@/lib/validation/auth";
import { cn } from "@/lib/utils";
import { login } from "./actions";
import { BrandPanel } from "./brand-panel";
import { ErrorBox, Field, PasswordField } from "./fields";
import { SignUpPanel } from "./sign-up-panel";

const MODES = ["signin", "signup"] as const;
type Mode = (typeof MODES)[number];

function SignInPanel() {
  const t = useTranslations();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });

  const onSubmit = (values: LoginValues) => {
    setError(null);
    startTransition(async () => {
      const result = await login(values);
      if (result?.error) setError(t("auth.login.error"));
    });
  };

  return (
    <div className="flex w-full flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h2 className="text-[1.75rem] font-bold leading-tight tracking-[-0.03em] sm:text-[2.1rem]">
          {t("auth.login.title")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("auth.login.subtitle")}</p>
      </div>

      <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
        <Field
          id="signin-email"
          icon={Mail}
          label={t("auth.login.email")}
          type="email"
          autoComplete="email"
          error={errors.email && t("auth.signup.errors.email")}
          {...register("email")}
        />
        <PasswordField
          id="signin-password"
          label={t("auth.login.password")}
          autoComplete="current-password"
          error={errors.password && t("auth.login.passwordError")}
          {...register("password")}
        />
        {error && <ErrorBox>{error}</ErrorBox>}
        <Button
          type="submit"
          size="lg"
          disabled={isPending}
          className="mt-1 h-13 w-full text-base"
        >
          {isPending ? t("common.loading") : t("auth.login.submit")}
          {!isPending && <ArrowRight />}
        </Button>
      </form>

      <p className="text-balance text-center text-xs text-muted-foreground">
        {t("auth.login.pendingNote")}
      </p>
    </div>
  );
}

export function AuthCard() {
  const t = useTranslations();
  const [mode, setMode] = useState<Mode>("signin");

  return (
    <main className="min-h-svh lg:grid lg:grid-cols-[1fr_1.05fr]">
      <div
        aria-hidden
        className="fixed inset-x-0 top-0 z-10 h-1 bg-grad-tri lg:hidden"
      />
      <BrandPanel />
      <section className="relative flex min-h-svh flex-col overflow-hidden bg-landing px-5 py-6 sm:px-8">
        <div className="flex items-center gap-2">
          <div className="flex min-w-0 items-center gap-2.5 lg:hidden">
            <BrandMark className="size-9" />
            <span className="truncate text-sm font-bold tracking-[-0.03em] min-[375px]:text-base sm:text-lg">
              {t("app.name")}
            </span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <LocaleSwitcher />
          </div>
        </div>

        <div
          className={cn(
            "mx-auto flex w-full flex-1 flex-col justify-center gap-8 py-8",
            mode === "signin" ? "max-w-[27rem]" : "max-w-[34rem]"
          )}
        >
          <div className="relative mx-auto grid w-full max-w-[27rem] grid-cols-2 rounded-full border bg-card p-1 shadow-sm">
            <span
              aria-hidden
              className={cn(
                "absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-grad-nav transition-transform duration-300 motion-reduce:transition-none",
                mode === "signup" && "translate-x-full"
              )}
            />
            {MODES.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
                className={cn(
                  "relative h-10 rounded-full px-2 text-sm font-semibold outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
                  mode === m
                    ? "text-white dark:text-[#140f22]"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {t(m === "signin" ? "auth.login.submit" : "auth.signup.title")}
              </button>
            ))}
          </div>
          <div key={mode} className="animate-in-up">
            {mode === "signin" ? (
              <SignInPanel />
            ) : (
              <SignUpPanel onDone={() => setMode("signin")} />
            )}
          </div>
        </div>
        <p className="text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} {t("app.name")}
        </p>
      </section>
    </main>
  );
}
