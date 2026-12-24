"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import {
  ArrowRight,
  Lock,
  type LucideIcon,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { BrandMark, SchoolCrest } from "@/components/brand-mark";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { loginSchema, type LoginValues } from "@/lib/validation/auth";
import { login } from "./actions";

function ErrorBox({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
      {children}
    </p>
  );
}

/** Large input with a leading icon; the wrapper carries the focus ring. */
function IconField({
  icon: Icon,
  ...props
}: React.ComponentProps<"input"> & { icon: LucideIcon }) {
  return (
    <div className="group/field flex h-13 items-center gap-2.5 rounded-2xl border-[1.5px] border-input bg-card px-3.5 transition-[border-color,box-shadow] focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/20 has-aria-invalid:border-destructive">
      <Icon className="size-[1.15rem] shrink-0 text-muted-foreground transition-colors group-focus-within/field:text-primary" />
      <input
        {...props}
        className="h-full min-w-0 flex-1 bg-transparent text-base outline-none sm:text-[0.95rem]"
      />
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
    <div className="flex w-full flex-col gap-8">
      <div className="flex flex-col gap-2">
        <p className="eyebrow">{t("auth.login.title")}</p>
        <h2 className="text-[1.75rem] font-bold leading-tight tracking-[-0.03em] sm:text-[2.1rem]">
          {t("auth.overlay.welcomeBackTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("auth.login.subtitle")}
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <Label htmlFor="signin-email">{t("auth.login.email")}</Label>
          <IconField
            icon={Mail}
            id="signin-email"
            aria-invalid={errors.email ? true : undefined}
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
        <div className="flex flex-col gap-2">
          <Label htmlFor="signin-password">{t("auth.login.password")}</Label>
          <IconField
            icon={Lock}
            id="signin-password"
            aria-invalid={errors.password ? true : undefined}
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
          className="mt-1 h-13 w-full text-base"
        >
          {isPending ? t("common.loading") : t("auth.login.submit")}
          {!isPending && <ArrowRight />}
        </Button>
      </form>

      <p className="text-center text-xs text-muted-foreground">
        {t("auth.login.contactAdmin")}
      </p>
    </div>
  );
}

const FEATURES = [
  { key: "feature1", dot: "bg-[#a978fa] ring-[#a978fa]/25" },
  { key: "feature2", dot: "bg-[#2dd4bf] ring-[#2dd4bf]/25" },
  { key: "feature3", dot: "bg-[#22d3ee] ring-[#22d3ee]/25" },
];

function BrandPanel() {
  const t = useTranslations();
  return (
    <section className="relative hidden overflow-hidden bg-hero p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
      <div aria-hidden className="absolute inset-0">
        <span className="blob -right-20 -top-24 size-80 bg-white/10" />
        <span className="blob -left-20 bottom-16 size-64 bg-[#2dd4bf]/25 [animation-duration:12s]" />
        <span className="blob bottom-1/3 right-16 size-40 bg-[#a978fa]/30 [animation-delay:-4s]" />
      </div>

      <div className="relative flex items-center gap-3">
        <SchoolCrest className="w-36" />
        <div className="leading-tight">
          <p className="text-2xl font-bold tracking-tight">{t("app.name")}</p>
          <p className="text-sm text-white/75">{t("app.tagline")}</p>
        </div>
      </div>

      <div className="relative max-w-xl animate-in-up">
        <span className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3.5 py-1.5 text-xs font-semibold backdrop-blur">
          <ShieldCheck aria-hidden className="size-3.5" />
          {t("auth.brand.eyebrow")}
        </span>
        <h1 className="mt-6 text-[2.75rem] font-bold leading-[1.08] tracking-[-0.03em] xl:text-[3.4rem]">
          <span className="bg-gradient-to-r from-[#c9b2ff] via-[#7ff0df] to-[#8bebfa] bg-clip-text text-transparent">
            {t("auth.brand.headline")}
          </span>
        </h1>
      </div>

      <ul className="relative flex flex-col gap-3">
        {FEATURES.map(({ key, dot }) => (
          <li key={key} className="flex items-center gap-3 text-sm font-medium">
            <span
              aria-hidden
              className={`size-2.5 shrink-0 rounded-full ring-4 ${dot}`}
            />
            {t(`auth.brand.${key}`)}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AuthCard() {
  const t = useTranslations("app");

  return (
    <main className="min-h-svh lg:grid lg:grid-cols-[1.05fr_1fr]">
      <div
        aria-hidden
        className="fixed inset-x-0 top-0 z-10 h-1 bg-grad-tri lg:hidden"
      />
      <BrandPanel />
      <section className="flex min-h-svh flex-col px-5 py-6 sm:px-8">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2.5 lg:hidden">
            <BrandMark className="size-9" />
            <span className="text-lg font-bold tracking-[-0.03em]">
              {t("name")}
            </span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <LocaleSwitcher />
          </div>
        </div>
        <div className="mx-auto flex w-full max-w-[26rem] flex-1 animate-in-up items-center py-10">
          <SignInPanel />
        </div>
        <p className="text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} {t("name")}
        </p>
      </section>
    </main>
  );
}
