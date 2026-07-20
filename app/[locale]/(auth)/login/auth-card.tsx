"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BrandMark } from "@/components/brand-mark";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  loginSchema,
  registerSchema,
  type LoginValues,
  type RegisterValues,
} from "@/lib/validation/auth";
import { login, register } from "./actions";

type Mode = "signin" | "signup";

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

function SignInPanel({ onSwitch }: { onSwitch: () => void }) {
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

      <p className="text-center text-sm text-muted-foreground lg:hidden">
        <button
          type="button"
          onClick={onSwitch}
          className="font-medium text-primary hover:underline"
        >
          {t("auth.switch.toSignup")}
        </button>
      </p>
    </div>
  );
}

function SignUpPanel({ onSwitch }: { onSwitch: () => void }) {
  const t = useTranslations();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const {
    register: field,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterValues>({ resolver: zodResolver(registerSchema) });

  const messageFor = (err: string) => {
    if (err === "email_taken") return t("auth.signup.emailTaken");
    if (err === "no_establishment") return t("auth.signup.noEstablishment");
    return t("auth.signup.error");
  };

  const onSubmit = (values: RegisterValues) => {
    setError(null);
    startTransition(async () => {
      const result = await register(values);
      if (result?.error) setError(messageFor(result.error));
    });
  };

  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-6">
      <div className="flex flex-col gap-2">
        <MobileBrand />
        <h2 className="font-serif text-2xl font-medium tracking-tight">
          {t("auth.signup.title")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("auth.signup.subtitle")}
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="signup-email">{t("auth.signup.email")}</Label>
          <Input
            id="signup-email"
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
          <Label htmlFor="signup-password">{t("auth.signup.password")}</Label>
          <Input
            id="signup-password"
            type="password"
            autoComplete="new-password"
            {...field("password")}
          />
          {errors.password && (
            <p className="text-sm text-destructive">
              {t("common.requiredField")}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="signup-confirm">
            {t("auth.signup.confirmPassword")}
          </Label>
          <Input
            id="signup-confirm"
            type="password"
            autoComplete="new-password"
            {...field("confirmPassword")}
          />
          {errors.confirmPassword && (
            <p className="text-sm text-destructive">
              {t("auth.signup.mismatch")}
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
          {isPending ? t("common.loading") : t("auth.signup.submit")}
        </Button>
        <p className="text-xs text-muted-foreground">
          {t("auth.signup.roleNote")}
        </p>
      </form>

      <p className="text-center text-sm text-muted-foreground lg:hidden">
        <button
          type="button"
          onClick={onSwitch}
          className="font-medium text-primary hover:underline"
        >
          {t("auth.switch.toSignin")}
        </button>
      </p>
    </div>
  );
}

function BrandOverlay({
  isSignup,
  onToggle,
}: {
  isSignup: boolean;
  onToggle: () => void;
}) {
  const t = useTranslations();
  return (
    <div
      className={cn(
        "hidden overflow-hidden bg-brand-gradient text-primary-foreground lg:absolute lg:inset-y-0 lg:left-0 lg:z-10 lg:flex lg:w-1/2 lg:flex-col lg:items-center lg:justify-center lg:gap-6 lg:p-12 lg:text-center lg:transition-transform lg:duration-500 lg:ease-[cubic-bezier(0.76,0,0.24,1)]",
        isSignup ? "lg:translate-x-full" : "lg:translate-x-0"
      )}
    >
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
          {isSignup
            ? t("auth.overlay.welcomeBackTitle")
            : t("auth.overlay.newHereTitle")}
        </h3>
        <p className="mx-auto max-w-xs text-sm text-primary-foreground/85">
          {isSignup
            ? t("auth.overlay.welcomeBackText")
            : t("auth.overlay.newHereText")}
        </p>
      </div>
      <Button
        variant="outline"
        size="lg"
        onClick={onToggle}
        className="relative border-white/40 bg-transparent text-primary-foreground hover:border-white/60 hover:bg-white/15 hover:text-primary-foreground"
      >
        {isSignup
          ? t("auth.overlay.welcomeBackCta")
          : t("auth.overlay.newHereCta")}
      </Button>
    </div>
  );
}

export function AuthCard() {
  const t = useTranslations("app");
  const [mode, setMode] = useState<Mode>("signin");
  const isSignup = mode === "signup";

  return (
    <div className="relative z-10 w-full max-w-4xl">
      <div className="mb-4 flex items-center justify-end gap-1">
        <ThemeToggle />
        <LocaleSwitcher />
      </div>

      <div className="relative overflow-hidden rounded-2xl border bg-card shadow-xl lg:min-h-[37rem]">
        {/* Sign-up — desktop left half */}
        <div
          className={cn(
            "flex-col justify-center p-8 sm:p-10 lg:absolute lg:inset-y-0 lg:left-0 lg:flex lg:w-1/2 lg:transition-opacity lg:duration-300",
            isSignup
              ? "flex lg:opacity-100 lg:delay-200"
              : "hidden lg:flex lg:pointer-events-none lg:opacity-0"
          )}
        >
          <SignUpPanel onSwitch={() => setMode("signin")} />
        </div>

        {/* Sign-in — desktop right half */}
        <div
          className={cn(
            "flex-col justify-center p-8 sm:p-10 lg:absolute lg:inset-y-0 lg:left-1/2 lg:flex lg:w-1/2 lg:transition-opacity lg:duration-300",
            isSignup
              ? "hidden lg:flex lg:pointer-events-none lg:opacity-0"
              : "flex lg:opacity-100 lg:delay-200"
          )}
        >
          <SignInPanel onSwitch={() => setMode("signup")} />
        </div>

        {/* Brand overlay — slides between halves (desktop only) */}
        <BrandOverlay
          isSignup={isSignup}
          onToggle={() => setMode(isSignup ? "signin" : "signup")}
        />
      </div>

      <p className="mt-6 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} {t("name")}
      </p>
    </div>
  );
}
