"use client";

import { Suspense, useRef, useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { ArrowRight, KeyRound, User } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { SchoolScene } from "@/components/school-scene";
import { Button } from "@/components/ui/button";
import { useAttempt } from "@/components/use-attempt";
import type { AuthFeatures } from "@/lib/auth/features";
import { loginSchema, type LoginValues } from "@/lib/validation/auth";
import { cn } from "@/lib/utils";
import { Link } from "@/i18n/navigation";
import { PHONE_BUTTON } from "@/lib/phone-button";
import { login } from "./actions";
import { SecondStepField } from "./second-step";
import { AuthShell } from "./auth-shell";
import { ErrorBox, Field, PasswordField } from "./fields";
import { GoogleButton } from "./google-button";
import { PhoneTopBar } from "./phone-top-bar";
import { SignUpPanel, type GoogleIdentity } from "./sign-up-panel";
import { Turnstile, type TurnstileHandle } from "./turnstile";

const MODES = ["signin", "signup"] as const;
type Mode = (typeof MODES)[number];

/** What came of a visit to Google that didn't end in a session. */
function ReturnNotice() {
  const t = useTranslations("auth.google");
  const error = useSearchParams().get("error");
  if (!error) return null;
  if (error === "pending") {
    return (
      <p role="status" className="rounded-xl bg-brand-soft px-3 py-2 text-sm text-brand-ink">
        {t("pending")}
      </p>
    );
  }
  return <ErrorBox>{t("failed")}</ErrorBox>;
}

function SignInPanel({
  phone,
  features,
}: {
  phone?: string;
  features: AuthFeatures;
}) {
  const t = useTranslations();
  const captcha = useRef<TurnstileHandle>(null);
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });

  // The password is right: what is left is the code of the second step.
  const [askCode, setAskCode] = useState(false);
  const [code, setCode] = useState("");
  // The anti-robot check already passed, for the second step.
  const [pass, setPass] = useState<string | null>(null);

  const onSubmit = (values: LoginValues) => {
    setError(null);
    startTransition(async () => {
      const check = pass ?? (await captcha.current?.take());
      if (typeof check !== "string") return setError(t("auth.captcha"));
      const result = await attempt(login({ ...values, code: askCode ? code : undefined }, check));
      if (result === null) return;
      if (result?.error === "code_needed") {
        setPass(result.pass);
        return setAskCode(true);
      }
      if (result?.error === "wrong_code") {
        setCode("");
        return setError(t("secondStep.errors.wrong_code"));
      }
      if (result?.error) {
        setAskCode(false);
        setPass(null);
        setCode("");
        setError(
          t(
            result.error === "captcha"
              ? "auth.captcha"
              : result.error === "too_many"
                ? "auth.login.tooMany"
                : "auth.login.error"
          )
        );
      }
    });
  };

  return (
    <div className="flex w-full flex-col max-md:flex-1">
      {/* Phones: the school's landscape fills what the form leaves free. */}
      <div className="relative start-1/2 -mt-2 min-h-44 w-screen flex-1 -translate-x-1/2 rtl:translate-x-1/2 overflow-hidden md:hidden">
        <SchoolScene className="absolute inset-0 size-full dark:brightness-75" />
        <div className="relative px-6 pt-2 text-[#22005d] [&>div>a]:ms-[-0.4rem] [&>div>a]:size-11 [&>div>a]:bg-[#dccbff]/85 dark:[&>div>a]:bg-[#a598bf]/85">
          <PhoneTopBar />
        </div>
      </div>
      <div className="flex flex-col gap-8 max-md:relative max-md:start-1/2 max-md:-mt-7 max-md:w-screen max-md:-translate-x-1/2 max-md:rtl:translate-x-1/2 max-md:gap-5 max-md:rounded-t-[1.75rem] max-md:bg-background max-md:px-6 max-md:pt-6">
        <div className="flex items-center gap-4 max-md:mx-auto max-md:w-full max-md:max-w-[27rem]">
          <div className="flex min-w-0 flex-1 flex-col gap-2 max-md:gap-1">
            <h2 className="text-[1.75rem] font-bold leading-tight tracking-[-0.03em] sm:text-[2.1rem]">
              {t("auth.login.title")}
            </h2>
            <p className="text-sm text-muted-foreground">{t("auth.login.subtitle")}</p>
          </div>
          <BrandMark className="h-14 rounded-xl md:hidden" />
        </div>
        <form noValidate onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="flex flex-col gap-5 max-md:mx-auto max-md:mt-1 max-md:w-full max-md:max-w-[27rem]">
          <Suspense>
            <ReturnNotice />
          </Suspense>
          {askCode && (
            <>
              <p className="text-sm">{t("secondStep.askText")}</p>
              <SecondStepField value={code} onChange={(e) => setCode(e.target.value)} />
            </>
          )}
          {/* Kept, out of sight: the code is sent with them. */}
          <div className={askCode ? "hidden" : "contents"}>
          {features.google && <GoogleButton />}
          <Field
            id="signin-email"
            icon={User}
            label={t("auth.login.identifier")}
            hint={t("auth.login.identifierHint")}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            error={errors.email && t("auth.signup.errors.required")}
            {...register("email")}
          />
          <PasswordField
            id="signin-password"
            label={t("auth.login.password")}
            autoComplete="current-password"
            error={errors.password && t("auth.login.passwordError")}
            {...register("password")}
          />
          {features.reset ? (
            <Link
              href="/login/forgot"
              className="-my-2 self-end rounded-lg py-1.5 text-sm font-semibold text-brand-ink outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              {t("auth.login.forgot")}
            </Link>
          ) : phone && (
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
          </div>
          {!pass && (
            <Turnstile ref={captcha} siteKey={features.turnstileKey} action="login" />
          )}
          {error && <ErrorBox>{error}</ErrorBox>}
          <Button
            type="submit"
            size="lg"
            disabled={isPending || (askCode && !code.trim())}
            className={cn("mt-1 h-13 w-full text-base", PHONE_BUTTON)}
          >
            {isPending
              ? t("common.loading")
              : t(askCode ? "secondStep.confirm" : "auth.login.submit")}
            {!isPending && <ArrowRight className="max-md:hidden" />}
          </Button>
        </form>

        <Button
          asChild
          variant="outline"
          className="-mt-2 h-14 text-base max-md:mx-auto max-md:w-full max-md:max-w-[27rem] md:h-12 md:text-sm"
        >
          <Link href="/login/code">
            <KeyRound aria-hidden />
            {t("auth.code.link")}
          </Link>
        </Button>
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
  features,
  bursarOpen,
  google,
}: {
  initialMode: Mode;
  /** The school's number, for a forgotten password. */
  phone?: string;
  features: AuthFeatures;
  bursarOpen: boolean;
  /** Set when the sign-up was started with Google. */
  google?: GoogleIdentity;
}) {
  const t = useTranslations();
  const [mode, setMode] = useState<Mode>(initialMode);

  return (
    <AuthShell wide={mode === "signup"}>
      <div className="relative mx-auto grid w-full max-w-[27rem] grid-cols-2 rounded-full border bg-card p-1 shadow-sm max-md:hidden">
        <span
          aria-hidden
          className={cn(
            "absolute inset-y-1 start-1 w-[calc(50%-0.25rem)] rounded-full bg-grad-nav transition-transform duration-300 motion-reduce:transition-none",
            mode === "signup" && "translate-x-full rtl:-translate-x-full"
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
          <SignInPanel phone={phone} features={features} />
        ) : (
          <SignUpPanel features={features} bursarOpen={bursarOpen} google={google} onDone={() => setMode("signin")} />
        )}
      </div>
    </AuthShell>
  );
}
