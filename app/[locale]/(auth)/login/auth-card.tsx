"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BrandMark } from "@/components/brand-mark";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { loginSchema, type LoginValues } from "@/lib/validation/auth";
import { login } from "./actions";

function ErrorBox({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
      {children}
    </p>
  );
}

function MobileBrand() {
  const t = useTranslations("app");
  return (
    <div className="flex items-center gap-2.5 lg:hidden">
      <BrandMark className="size-9" />
      <span className="text-sm font-bold tracking-tight">{t("name")}</span>
    </div>
  );
}

function SignInPanel() {
  const t = useTranslations();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const {
    register: field,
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
    <div className="mx-auto flex w-full max-w-sm flex-col gap-6">
      <div className="flex flex-col gap-2">
        <MobileBrand />
        <h2 className="font-serif text-2xl font-medium tracking-tight">
          {t("auth.login.title")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("auth.login.subtitle")}
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="signin-email">{t("auth.login.email")}</Label>
          <Input
            id="signin-email"
            type="email"
            autoComplete="email"
            {...field("email")}
          />
          {errors.email && (
            <p className="text-sm text-destructive">
              {t("common.requiredField")}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="signin-password">{t("auth.login.password")}</Label>
          <Input
            id="signin-password"
            type="password"
            autoComplete="current-password"
            {...field("password")}
          />
          {errors.password && (
            <p className="text-sm text-destructive">
              {t("common.requiredField")}
            </p>
          )}
        </div>
        {error && <ErrorBox>{error}</ErrorBox>}
        <Button
          type="submit"
          size="lg"
          disabled={isPending}
          className="mt-1 w-full"
        >
          {isPending ? t("common.loading") : t("auth.login.submit")}
        </Button>
      </form>

      <p className="text-center text-xs text-muted-foreground">
        {t("auth.login.contactAdmin")}
      </p>
    </div>
  );
}

function BrandPanel() {
  const t = useTranslations();
  return (
    <div className="relative hidden overflow-hidden bg-brand-gradient p-12 text-center text-primary-foreground lg:flex lg:flex-col lg:items-center lg:justify-center lg:gap-6">
      <div aria-hidden className="absolute inset-0 bg-dots opacity-[0.15]" />
      <div
        aria-hidden
        className="absolute -left-20 -top-24 size-80 rounded-full bg-white/15 blur-3xl"
      />
      <div
        aria-hidden
        className="absolute -bottom-28 -right-16 size-80 rounded-full bg-black/20 blur-3xl"
      />

      <BrandMark className="relative size-12 ring-white/25" />
      <div className="relative flex flex-col gap-2">
        <h3 className="font-serif text-2xl font-medium tracking-tight">
          {t("auth.overlay.welcomeBackTitle")}
        </h3>
        <p className="mx-auto max-w-xs text-sm text-primary-foreground/85">
          {t("auth.overlay.welcomeBackText")}
        </p>
      </div>
    </div>
  );
}

export function AuthCard() {
  const t = useTranslations("app");

  return (
    <div className="relative z-10 w-full max-w-4xl">
      <div className="mb-4 flex items-center justify-end gap-1">
        <ThemeToggle />
        <LocaleSwitcher />
      </div>

      <div className="grid overflow-hidden rounded-2xl border bg-card shadow-xl lg:min-h-[37rem] lg:grid-cols-2">
        <BrandPanel />
        <div className="flex flex-col justify-center p-8 sm:p-10">
          <SignInPanel />
        </div>
      </div>

      <p className="mt-6 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} {t("name")}
      </p>
    </div>
  );
}
