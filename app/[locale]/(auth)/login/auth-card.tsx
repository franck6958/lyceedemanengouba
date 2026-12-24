"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { ArrowRight, Mail } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { SchoolScene } from "@/components/school-scene";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { loginSchema, type LoginValues } from "@/lib/validation/auth";
import { cn } from "@/lib/utils";
import { Link } from "@/i18n/navigation";
import { PHONE_BUTTON } from "@/lib/phone-button";
import { login } from "./actions";
import { BrandPanel } from "./brand-panel";
import { ErrorBox, Field, PasswordField } from "./fields";
import { PhoneTopBar } from "./phone-top-bar";
import { SignUpPanel } from "./sign-up-panel";

const MODES = ["signin", "signup"] as const;
type Mode = (typeof MODES)[number];

function SignInPanel({ phone }: { phone?: string }) {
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
    <div className="flex w-full flex-col max-md:flex-1">
      {/* Phones: the school's landscape fills what the form leaves free. */}
      <div className="relative left-1/2 -mt-2 min-h-44 w-screen flex-1 -translate-x-1/2 overflow-hidden md:hidden">
        <SchoolScene className="absolute inset-0 size-full dark:brightness-75" />
        <div className="relative px-6 pt-2 text-[#22005d] [&>div>a]:ml-[-0.4rem] [&>div>a]:size-11 [&>div>a]:bg-[#dccbff]/85 dark:[&>div>a]:bg-[#a598bf]/85">
          <PhoneTopBar />
        </div>
      </div>
      <div className="flex flex-col gap-8 max-md:relative max-md:left-1/2 max-md:-mt-7 max-md:w-screen max-md:-translate-x-1/2 max-md:gap-5 max-md:rounded-t-[1.75rem] max-md:bg-background max-md:px-6 max-md:pt-6">
        <div className="flex items-center gap-4 max-md:mx-auto max-md:w-full max-md:max-w-[27rem]">
          <div className="flex min-w-0 flex-1 flex-col gap-2 max-md:gap-1">
            <h2 className="text-[1.75rem] font-bold leading-tight tracking-[-0.03em] sm:text-[2.1rem]">
              {t("auth.login.title")}
            </h2>
            <p className="text-sm text-muted-foreground">{t("auth.login.subtitle")}</p>
          </div>
          <BrandMark className="h-14 rounded-xl md:hidden" />
        </div>
        <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5 max-md:mx-auto max-md:mt-1 max-md:w-full max-md:max-w-[27rem]">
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
          {phone && (
            <p className="-my-1 text-sm text-muted-foreground md:hidden">
              {t("auth.login.forgot")}{" "}
              <a
                href={`tel:${phone.replace(/[^+\d]/g, "")}`}
                className="inline-block whitespace-nowrap py-1 font-semibold text-brand-ink"
              >
                {t("auth.login.call", { phone })}
              </a>
            </p>
          )}
          {error && <ErrorBox>{error}</ErrorBox>}
          <Button
            type="submit"
            size="lg"
            disabled={isPending}
            className={cn("mt-1 h-13 w-full text-base", PHONE_BUTTON)}
          >
            {isPending ? t("common.loading") : t("auth.login.submit")}
            {!isPending && <ArrowRight className="max-md:hidden" />}
          </Button>
        </form>

        <Button
          asChild
          variant="outline"
          className="-mt-2 h-14 border-muted-foreground bg-transparent text-base max-md:mx-auto max-md:w-full max-md:max-w-[27rem] md:hidden"
        >
          <Link href="/login/signup">{t("auth.signup.title")}</Link>
        </Button>
        <p className="text-balance text-center text-xs text-muted-foreground">
          {t("auth.login.pendingNote")}
        </p>
      </div>
    </div>
  );
}

export function AuthCard({
  initialMode,
  phone,
}: {
  initialMode: Mode;
  /** The school's number, for a forgotten password. */
  phone?: string;
}) {
  const t = useTranslations();
  const [mode, setMode] = useState<Mode>(initialMode);

  return (
    <main className="min-h-svh lg:grid lg:grid-cols-[1fr_1.05fr]">
      <div
        aria-hidden
        className="fixed inset-x-0 top-0 z-10 h-1 bg-grad-tri max-md:hidden lg:hidden"
      />
      <BrandPanel />
      <section className="relative flex min-h-svh flex-col overflow-hidden bg-landing px-5 py-6 max-md:bg-none! max-md:px-6 max-md:pt-2 sm:px-8">
        <div className="flex items-center gap-2 max-md:hidden">
          <div className="flex min-w-0 items-center gap-2.5 lg:hidden">
            <BrandMark />
            <span className="truncate text-sm font-bold tracking-[-0.03em] min-[400px]:text-base sm:text-lg">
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
            "mx-auto flex w-full flex-1 flex-col justify-center gap-8 py-8 max-md:py-0",
            mode === "signin" ? "max-w-[27rem]" : "max-w-[34rem]"
          )}
        >
          <div className="relative mx-auto grid w-full max-w-[27rem] grid-cols-2 rounded-full border bg-card p-1 shadow-sm max-md:hidden">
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
          <div key={mode} className="animate-in-up max-md:flex max-md:flex-1">
            {mode === "signin" ? (
              <SignInPanel phone={phone} />
            ) : (
              <SignUpPanel onDone={() => setMode("signin")} />
            )}
          </div>
        </div>
        <p className="text-center text-xs text-muted-foreground max-md:hidden">
          © {new Date().getFullYear()} {t("app.name")}
        </p>
      </section>
    </main>
  );
}
