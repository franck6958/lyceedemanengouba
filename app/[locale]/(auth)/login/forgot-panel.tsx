"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { ArrowLeft, Check, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { PHONE_BUTTON } from "@/lib/phone-button";
import { cn } from "@/lib/utils";
import {
  CODE_LENGTH,
  CODE_MINUTES,
  RESEND_SECONDS,
  newPasswordSchema,
  resetEmailSchema,
  type NewPasswordValues,
} from "@/lib/validation/password-reset";
import {
  requestResetCode,
  setNewPassword,
  verifyResetCode,
} from "./forgot-actions";
import { ErrorBox, Field, PasswordField } from "./fields";
import { PhoneTopBar } from "./phone-top-bar";
import { Turnstile, type TurnstileHandle } from "./turnstile";

type Step = "email" | "code" | "password" | "done";
const STEPS: Step[] = ["email", "code", "password"];
const SUBMIT = cn("h-13 w-full text-base", PHONE_BUTTON);

/** One real input under six boxes: pasting and the phone's code suggestion
 *  work as usual. */
function CodeInput({
  value,
  onChange,
  label,
  invalid,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  invalid: boolean;
  disabled: boolean;
}) {
  return (
    <div className="group relative">
      <input
        id="reset-code"
        autoFocus
        inputMode="numeric"
        autoComplete="one-time-code"
        aria-label={label}
        aria-invalid={invalid || undefined}
        disabled={disabled}
        value={value}
        onChange={(e) =>
          onChange(e.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH))
        }
        className="absolute inset-0 z-10 size-full cursor-text text-base opacity-0"
      />
      <div aria-hidden className="grid grid-cols-6 gap-2 sm:gap-3">
        {Array.from({ length: CODE_LENGTH }, (_, i) => (
          <span
            key={i}
            className={cn(
              "grid h-14 place-items-center rounded-2xl border-[1.5px] border-input bg-card text-2xl font-bold tabular-nums transition-[border-color,box-shadow] max-md:rounded-lg max-md:border max-md:border-muted-foreground max-md:bg-transparent sm:h-16",
              value[i] && "border-primary/60 max-md:border-primary",
              i === Math.min(value.length, CODE_LENGTH - 1) &&
                "group-focus-within:border-primary group-focus-within:ring-4 group-focus-within:ring-primary/20",
              invalid && "border-destructive max-md:border-destructive",
            )}
          >
            {value[i]}
          </span>
        ))}
      </div>
    </div>
  );
}

export function ForgotPanel({
  phone,
  turnstileKey,
}: {
  phone?: string;
  turnstileKey: string | null;
}) {
  const t = useTranslations("auth.forgot");
  const tAuth = useTranslations("auth");
  const tCommon = useTranslations("common");
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [request, setRequest] = useState("");
  const [code, setCode] = useState("");
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** When a new code may be asked for, and the seconds left until then. */
  const [resendAt, setResendAt] = useState(0);
  const [wait, setWait] = useState(0);
  const [isPending, startTransition] = useTransition();
  const captcha = useRef<TurnstileHandle>(null);
  const emailForm = useForm<{ email: string }>({
    resolver: zodResolver(resetEmailSchema),
  });
  const passwordForm = useForm<NewPasswordValues>({
    resolver: zodResolver(newPasswordSchema),
    defaultValues: { password: "", confirm: "" },
  });

  useEffect(() => {
    const tick = () =>
      setWait(Math.max(0, Math.ceil((resendAt - Date.now()) / 1000)));
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [resendAt]);

  const run = (task: () => Promise<void>) => {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      try {
        await task();
      } catch {
        setError(t("errors.unavailable"));
      }
    });
  };

  const send = (address: string) =>
    run(async () => {
      const check = await captcha.current?.take();
      if (typeof check !== "string") return setError(tAuth("captcha"));
      const result = await requestResetCode(address, check);
      if ("error" in result) {
        if (result.error === "wait") {
          setResendAt(Date.now() + result.seconds * 1000);
          setError(t("errors.wait", { seconds: result.seconds }));
        } else {
          setError(
            result.error === "captcha"
              ? tAuth("captcha")
              : t(`errors.${result.error}`),
          );
        }
        return;
      }
      if (step === "code") setNotice(t("resent"));
      setEmail(address);
      setRequest(result.id);
      setCode("");
      setResendAt(Date.now() + RESEND_SECONDS * 1000);
      setStep("code");
    });

  const verify = (value: string) =>
    run(async () => {
      const result = await verifyResetCode(request, value);
      if ("token" in result && result.token) {
        setToken(result.token);
        setStep("password");
        return;
      }
      setCode("");
      setError(
        "left" in result
          ? t("errors.wrong", { left: result.left ?? 0 })
          : t(`errors.${result.error === "blocked" ? "blocked" : "expired"}`),
      );
    });

  const backToEmail = () => {
    setError(null);
    setNotice(null);
    setCode("");
    setStep("email");
  };

  const save = (values: NewPasswordValues) =>
    run(async () => {
      const result = await setNewPassword(token, values);
      if ("success" in result) {
        setStep("done");
      } else if (result.error === "expired") {
        backToEmail();
        setError(t("errors.sessionExpired"));
      } else {
        setError(tAuth("signup.errors.weak"));
      }
    });

  if (step === "done") {
    return (
      <div className="flex w-full flex-col items-center justify-center gap-4 text-center max-md:flex-1">
        <span className="preview-pop grid size-20 place-items-center rounded-full bg-grad-brand text-white shadow-lg max-md:bg-none! max-md:bg-brand-soft max-md:text-brand-ink max-md:shadow-none dark:text-[#140f22]">
          <Check aria-hidden className="size-9" strokeWidth={3} />
        </span>
        <h2
          role="status"
          className="text-[1.75rem] font-bold tracking-[-0.03em]"
        >
          {t("doneTitle")}
        </h2>
        <p className="text-balance text-sm text-muted-foreground">
          {t("doneText")}
        </p>
        <Button asChild size="lg" className={cn(SUBMIT, "mt-4")}>
          <Link href="/login">{tAuth("login.submit")}</Link>
        </Button>
      </div>
    );
  }

  const index = STEPS.indexOf(step);
  const passwordErrors = passwordForm.formState.errors;
  return (
    <div className="flex w-full flex-col gap-7 max-md:flex-1 max-md:gap-6">
      <PhoneTopBar
        title={t("title")}
        backTo="/login"
        onBack={step === "code" ? backToEmail : undefined}
      />
      <div className="flex flex-col gap-2 max-md:-mt-2">
        <div aria-hidden className="mb-5 flex gap-1.5">
          {STEPS.map((s, i) => (
            <span
              key={s}
              className={cn(
                "h-1 flex-1 rounded-full transition-colors",
                i <= index ? "bg-brand-ink" : "bg-input",
              )}
            />
          ))}
        </div>
        <p role="status" className="text-sm text-muted-foreground">
          {t("step", { step: index + 1 })}
        </p>
        <h2 className="text-[1.75rem] font-bold leading-tight tracking-[-0.03em] sm:text-[2.1rem]">
          {t(`${step}.title`)}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t(`${step}.text`, { minutes: CODE_MINUTES })}
        </p>
        {step === "code" && (
          <p className="mt-1 max-w-full self-start truncate rounded-full bg-brand-soft px-4 py-2 text-sm font-semibold text-brand-ink">
            {email}
          </p>
        )}
      </div>

      {step === "email" && (
        <form
          noValidate
          onSubmit={(e) =>
            void emailForm.handleSubmit((v) => send(v.email.trim()))(e)
          }
          className="flex flex-col gap-5"
        >
          <Field
            id="reset-email"
            icon={Mail}
            label={tAuth("login.email")}
            type="email"
            autoComplete="email"
            error={
              emailForm.formState.errors.email && tAuth("signup.errors.email")
            }
            {...emailForm.register("email")}
          />
          <Turnstile ref={captcha} siteKey={turnstileKey} action="reset" />
          {error && <ErrorBox>{error}</ErrorBox>}
          <Button
            type="submit"
            size="lg"
            disabled={isPending}
            className={SUBMIT}
          >
            {isPending ? tCommon("loading") : t("email.submit")}
          </Button>
        </form>
      )}

      {step === "code" && (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (code.length === CODE_LENGTH) verify(code);
            else setError(t("errors.incomplete"));
          }}
          className="flex flex-col gap-5"
        >
          <CodeInput
            value={code}
            label={t("code.label")}
            invalid={!!error}
            disabled={isPending}
            onChange={(value) => {
              setCode(value);
              setError(null);
              if (value.length === CODE_LENGTH && code.length < CODE_LENGTH)
                verify(value);
            }}
          />
          {error && <ErrorBox>{error}</ErrorBox>}
          {notice && (
            <p
              role="status"
              className="rounded-xl bg-brand-soft px-3 py-2 text-sm text-brand-ink"
            >
              {notice}
            </p>
          )}
          <Button
            type="submit"
            size="lg"
            disabled={isPending}
            className={SUBMIT}
          >
            {isPending ? tCommon("loading") : t("code.submit")}
          </Button>
          <Turnstile ref={captcha} siteKey={turnstileKey} action="reset" />
          <div className="flex flex-col items-center gap-1 text-center text-sm text-muted-foreground">
            <p>{t("code.nothing")}</p>
            <button
              type="button"
              disabled={wait > 0 || isPending}
              onClick={() => send(email)}
              className="min-h-11 rounded-lg px-3 font-semibold text-brand-ink outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:font-normal disabled:text-muted-foreground"
            >
              {wait > 0 ? t("code.wait", { seconds: wait }) : t("code.resend")}
            </button>
            {phone && (
              <a
                href={`tel:${phone.replace(/[^+\d]/g, "")}`}
                className="font-semibold text-brand-ink"
              >
                {tAuth("login.call", { phone })}
              </a>
            )}
          </div>
        </form>
      )}

      {step === "password" && (
        <form
          noValidate
          onSubmit={passwordForm.handleSubmit(save)}
          className="flex flex-col gap-5 max-md:gap-6"
        >
          <PasswordField
            id="reset-password"
            label={t("password.new")}
            hint={tAuth("signup.passwordHint")}
            autoComplete="new-password"
            error={passwordErrors.password && tAuth("signup.errors.weak")}
            {...passwordForm.register("password")}
          />
          <PasswordField
            id="reset-confirm"
            label={t("password.confirm")}
            autoComplete="new-password"
            error={passwordErrors.confirm && t("errors.mismatch")}
            {...passwordForm.register("confirm")}
          />
          {error && <ErrorBox>{error}</ErrorBox>}
          <Button
            type="submit"
            size="lg"
            disabled={isPending}
            className={SUBMIT}
          >
            {isPending ? tCommon("loading") : t("password.submit")}
          </Button>
        </form>
      )}

      <Link
        href="/login"
        className="inline-flex items-center gap-2 self-center rounded-lg text-sm font-semibold text-brand-ink max-md:hidden"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {tAuth("signup.backToSignIn")}
      </Link>
    </div>
  );
}
