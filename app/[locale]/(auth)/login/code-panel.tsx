"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import {
  ArrowLeft,
  GraduationCap,
  Hash,
  KeyRound,
  Mail,
  Phone,
  User,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAttempt } from "@/components/use-attempt";
import { Link } from "@/i18n/navigation";
import { readCouponHash, type AccessKind } from "@/lib/access-code-format";
import { PHONE_BUTTON } from "@/lib/phone-button";
import { cn } from "@/lib/utils";
import {
  parentAccessSchema,
  pupilAccessSchema,
  type ParentAccessValues,
} from "@/lib/validation/access-code";
import { RELATIONSHIPS } from "@/lib/validation/account-request";
import { openAsParent, openAsPupil } from "./code-actions";
import { ErrorBox, Field, PasswordField } from "./fields";
import { PhoneTopBar } from "./phone-top-bar";
import { Turnstile, type TurnstileHandle } from "./turnstile";

const KINDS = [
  { kind: "pupil", icon: GraduationCap },
  { kind: "parent", icon: Users },
] as const;
const FIELD_ERRORS = ["email", "phone", "weak"] as const;
const ERRORS = [
  "code",
  "used",
  "closed",
  "phone_known",
  "phone_taken",
  "email_taken",
  "invalid",
] as const;

const PILL =
  "flex min-h-12 cursor-pointer items-center gap-2.5 rounded-2xl border-[1.5px] border-input bg-card px-4 text-sm font-semibold transition-colors hover:border-primary/60 has-checked:border-primary has-checked:bg-brand-soft has-checked:text-brand-ink has-focus-visible:ring-4 has-focus-visible:ring-primary/20";

/** Opens an account at once, or replaces a forgotten password, with the code
 *  the school gave. */
export function CodePanel({ turnstileKey }: { turnstileKey: string | null }) {
  const t = useTranslations("auth.code");
  const tAuth = useTranslations("auth");
  const tCommon = useTranslations("common");
  const [kind, setKind] = useState<AccessKind>("pupil");
  const [error, setError] = useState<string | null>(null);
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const captcha = useRef<TurnstileHandle>(null);
  const {
    register,
    control,
    handleSubmit,
    setValue,
    clearErrors,
    formState: { errors },
  } = useForm<ParentAccessValues>({
    resolver: zodResolver(
      kind === "pupil" ? pupilAccessSchema : parentAccessSchema
    ) as unknown as Resolver<ParentAccessValues>,
    defaultValues: {
      matricule: "",
      code: "",
      last_name: "",
      first_name: "",
      phone: "",
      email: "",
      password: "",
    },
  });
  const relationship = useWatch({ control, name: "relationship" });

  // What the QR code carries; then out of the address bar and the history.
  useEffect(() => {
    const read = () => {
      const given = readCouponHash(window.location.hash);
      if (!given) return;
      setKind(given.kind);
      setValue("matricule", given.matricule);
      setValue("code", given.code);
      window.history.replaceState(window.history.state, "", window.location.pathname);
    };
    const first = setTimeout(read, 0);
    window.addEventListener("hashchange", read);
    return () => {
      clearTimeout(first);
      window.removeEventListener("hashchange", read);
    };
  }, [setValue]);

  const message = (fieldError?: { message?: string }) => {
    if (!fieldError) return null;
    if (fieldError.message === "code") return t("codeFormat");
    const code = FIELD_ERRORS.find((c) => c === fieldError.message);
    return tAuth(`signup.errors.${code ?? "required"}`);
  };

  const send = (replace: boolean) =>
    handleSubmit((values) => {
      setError(null);
      startTransition(async () => {
        const check = await captcha.current?.take();
        if (typeof check !== "string") return setError("captcha");
        const result =
          kind === "pupil"
            ? await attempt(openAsPupil(values, check))
            : await attempt(openAsParent({ ...values, replace }, check));
        if (result === null) return;
        if (result?.error) setError(result.error);
      });
    });

  const errorText = () => {
    if (error === "captcha") return tAuth("captcha");
    return t(`errors.${ERRORS.find((e) => e === error) ?? "invalid"}`);
  };

  return (
    <div className="flex w-full flex-col gap-6 max-md:flex-1">
      <PhoneTopBar title={t("title")} backTo="/login" />
      <div className="flex flex-col gap-2 max-md:-mt-2">
        <h2 className="text-[1.75rem] font-bold leading-tight tracking-[-0.03em] max-md:hidden sm:text-[2.1rem]">
          {t("title")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      <form
        noValidate
        onSubmit={(e) => void send(false)(e)}
        className="flex flex-col gap-5 max-md:gap-6"
      >
        <fieldset>
          <legend className="mb-2.5 text-sm font-semibold">
            {tAuth("signup.whoAreYou")}
          </legend>
          <div className="grid grid-cols-2 gap-3">
            {KINDS.map(({ kind: value, icon: Icon }) => (
              <label key={value} className={PILL}>
                <input
                  type="radio"
                  name="kind"
                  className="sr-only"
                  checked={kind === value}
                  onChange={() => {
                    setKind(value);
                    setError(null);
                    clearErrors();
                  }}
                />
                <Icon aria-hidden className="size-5 shrink-0" />
                {t(value)}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-4 max-md:gap-6 sm:grid-cols-2">
          <Field
            id="code-matricule"
            icon={Hash}
            label={t(kind === "pupil" ? "matricule" : "childMatricule")}
            autoComplete="off"
            autoCapitalize="characters"
            error={message(errors.matricule)}
            {...register("matricule")}
          />
          <Field
            id="code-code"
            icon={KeyRound}
            label={t("code")}
            placeholder="XXXX-XXXX"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            error={message(errors.code)}
            {...register("code")}
          />
          {kind === "parent" && (
            <>
              <Field
                id="code-last-name"
                icon={User}
                label={tAuth("signup.lastName")}
                autoComplete="family-name"
                error={message(errors.last_name)}
                {...register("last_name")}
              />
              <Field
                id="code-first-name"
                icon={User}
                label={tAuth("signup.firstName")}
                autoComplete="given-name"
                error={message(errors.first_name)}
                {...register("first_name")}
              />
            </>
          )}
        </div>

        {kind === "parent" && (
          <>
            <fieldset>
              <legend className="mb-2 text-sm font-medium leading-none">
                {tAuth("signup.relationship")}
              </legend>
              <div className="flex flex-wrap gap-2">
                {RELATIONSHIPS.map((value) => (
                  <label key={value} className={cn(PILL, "rounded-full")}>
                    <input
                      type="radio"
                      name="relationship"
                      className="sr-only"
                      checked={relationship === value}
                      onChange={() => {
                        setValue("relationship", value);
                        clearErrors("relationship");
                      }}
                    />
                    {tAuth(`signup.relationships.${value}`)}
                  </label>
                ))}
              </div>
              {errors.relationship && (
                <p className="mt-2 text-xs text-destructive">
                  {message({ message: "required" })}
                </p>
              )}
            </fieldset>
            <Field
              id="code-phone"
              icon={Phone}
              label={tAuth("signup.phone")}
              hint={t("phoneHint")}
              type="tel"
              autoComplete="tel"
              placeholder="6XX XX XX XX"
              error={message(errors.phone)}
              {...register("phone")}
            />
          </>
        )}

        <PasswordField
          id="code-password"
          label={t("password")}
          hint={tAuth("signup.passwordHint")}
          autoComplete="new-password"
          error={message(errors.password)}
          {...register("password")}
        />
        <Field
          id="code-email"
          icon={Mail}
          label={t("email")}
          hint={t("emailHint")}
          type="email"
          autoComplete="email"
          error={message(errors.email)}
          {...register("email")}
        />

        <Turnstile ref={captcha} siteKey={turnstileKey} action="signup" />
        {error && <ErrorBox>{errorText()}</ErrorBox>}
        {error === "phone_known" && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={isPending}
            onClick={() => void send(true)()}
          >
            {t("replace")}
          </Button>
        )}
        <Button
          type="submit"
          size="lg"
          disabled={isPending}
          className={cn("h-13 w-full text-base", PHONE_BUTTON)}
        >
          {isPending ? tCommon("loading") : t("submit")}
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          {t(kind === "pupil" ? "pupilSignIn" : "parentSignIn")}
        </p>
      </form>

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
