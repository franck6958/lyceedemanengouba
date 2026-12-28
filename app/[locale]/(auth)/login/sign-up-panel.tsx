"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import {
  ArrowRight,
  BookOpen,
  Building2,
  CalendarDays,
  Check,
  Clock,
  GraduationCap,
  Hash,
  Mail,
  Phone,
  Plus,
  Trash2,
  User,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AuthFeatures } from "@/lib/auth/features";
import {
  ADMINISTRATION_ROLES,
  MAX_CHILDREN,
  RELATIONSHIPS,
  accountRequestSchema,
  googleRequestSchema,
  type AccountRequestValues,
} from "@/lib/validation/account-request";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { PHONE_BUTTON } from "@/lib/phone-button";
import { PhoneTopBar } from "./phone-top-bar";
import { ErrorBox, Field, PasswordField } from "./fields";
import { GoogleButton } from "./google-button";
import { requestAccount } from "./signup-actions";
import { Turnstile, type TurnstileHandle } from "./turnstile";

export type GoogleIdentity = { email: string; firstName: string; lastName: string };

const PROFILES = [
  { key: "parent", space: "parent", icon: Users, chip: "chip-lavender" },
  { key: "teacher", space: "teacher", icon: GraduationCap, chip: "chip-mint" },
  { key: "administration", space: "admin", icon: Building2, chip: "chip-aqua" },
] as const;
type Profile = (typeof PROFILES)[number]["key"];

const FIELD_ERRORS = ["required", "email", "phone", "weak"] as const;
const EMPTY_CHILD = { matricule: "", dob: "" };

/** Radio buttons drawn as pills. */
function Choice<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  error,
  className,
}: {
  className?: string;
  legend: string;
  name: string;
  options: { value: T; label: string }[];
  value: T | undefined;
  onChange: (value: T) => void;
  error?: string | null;
}) {
  return (
    <fieldset className={className}>
      <legend className="mb-2 text-sm font-medium leading-none">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={o.value}
            className="flex min-h-10 max-md:min-h-12 cursor-pointer items-center rounded-full border-[1.5px] border-input bg-card px-4 text-sm font-medium transition-colors hover:border-primary/60 has-checked:border-primary has-checked:bg-brand-soft has-checked:text-brand-ink has-focus-visible:ring-4 has-focus-visible:ring-primary/20"
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            {o.label}
          </label>
        ))}
      </div>
      {error && <p className="mt-2 text-xs text-destructive">{error}</p>}
    </fieldset>
  );
}

function RequestSent({
  email,
  google,
  onDone,
}: {
  email: string;
  google: boolean;
  onDone: () => void;
}) {
  const t = useTranslations("auth.signup");
  return (
    <div className="flex flex-col items-center gap-4 text-center max-md:flex-1 max-md:items-stretch max-md:pt-24 max-md:text-start">
      <span className="preview-pop grid size-20 place-items-center rounded-full bg-grad-brand text-white shadow-lg dark:text-[#140f22] max-md:rounded-3xl max-md:bg-none! max-md:bg-brand-soft max-md:text-brand-ink max-md:shadow-none">
        <Check className="size-9" strokeWidth={3} />
      </span>
      <h2 role="status" className="text-[1.75rem] font-bold tracking-[-0.03em]">
        {t("sentTitle")}
      </h2>
      <p className="text-balance text-sm text-muted-foreground max-md:hidden">{t(google ? "sentTextGoogle" : "sentText")}</p>
      <ol className="mt-2 flex flex-col gap-6 md:hidden">
        {(["received", "checked", "opened"] as const).map((key, i) => (
          <li key={key} className="flex gap-4">
            <span
              aria-hidden
              className={cn(
                "grid size-8 shrink-0 place-items-center rounded-full",
                i === 0
                  ? "bg-brand-ink text-primary-foreground"
                  : "border border-muted-foreground text-muted-foreground"
              )}
            >
              {i === 0 ? <Check className="size-4" /> : <Clock className="size-4" />}
            </span>
            <div>
              <p className="font-semibold">{t(`sentSteps.${key}.title`)}</p>
              <p className="text-sm text-muted-foreground">{t(google && key === "opened" ? "openedGoogle" : `sentSteps.${key}.text`)}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="max-w-full truncate rounded-full bg-brand-soft px-4 py-2 text-sm font-semibold text-brand-ink max-md:self-start">
        {email}
      </p>
      <Button size="lg" variant="outline" onClick={onDone} className="mt-2 max-md:mt-auto max-md:h-14 max-md:text-base">
        {t("backToSignIn")}
      </Button>
    </div>
  );
}

export function SignUpPanel({
  onDone,
  features,
  bursarOpen,
  google,
}: {
  onDone: () => void;
  features: AuthFeatures;
  /** False once the school has a bursar: the function is no longer offered. */
  bursarOpen: boolean;
  google?: GoogleIdentity;
}) {
  const tAuth = useTranslations("auth");
  const captcha = useRef<TurnstileHandle>(null);
  const t = useTranslations("auth.signup");
  const tSpaces = useTranslations("landing.spaces");
  const tRoles = useTranslations("roles");
  const tCommon = useTranslations("common");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Phones show the form in two steps; wider screens show all of it. */
  const [step, setStep] = useState<1 | 2>(1);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const {
    register,
    control,
    handleSubmit,
    setValue,
    clearErrors,
    getValues,
    setError: setFieldError,
    trigger,
    formState: { errors },
  } = useForm<AccountRequestValues>({
    resolver: zodResolver(google ? googleRequestSchema : accountRequestSchema),
    defaultValues: {
      last_name: google?.lastName ?? "",
      first_name: google?.firstName ?? "",
      email: google?.email ?? "",
      phone: "",
      password: "",
      subject: "",
      children: [],
      website: "",
    },
  });
  const { fields: children, append, remove } = useFieldArray({ control, name: "children" });
  const role = useWatch({ control, name: "role" });
  const relationship = useWatch({ control, name: "relationship" });

  // The step is a history entry, so that Android's back gesture returns to the
  // first step instead of leaving the form.
  useEffect(() => {
    const back = () => setStep(1);
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);

  const goToDetails = async () => {
    clearErrors();
    const { subject, relationship } = getValues();
    const valid = await trigger(["role", "children"]);
    // Checked by the schema only once every other field is filled in.
    const noSubject = profile === "teacher" && !subject?.trim();
    const noRelationship = profile === "parent" && !relationship;
    if (noSubject) setFieldError("subject", { message: "required" });
    if (noRelationship) setFieldError("relationship", { message: "required" });
    if (!valid || noSubject || noRelationship) return;
    window.history.pushState(null, "");
    setStep(2);
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  const message = (fieldError?: { message?: string }) => {
    if (!fieldError) return null;
    const code = FIELD_ERRORS.find((c) => c === fieldError.message);
    return t(`errors.${code ?? "required"}`);
  };

  const chooseProfile = (next: Profile) => {
    if (next === profile) return;
    setProfile(next);
    setError(null);
    clearErrors();
    // Undefined until the function is chosen: the form can't be sent without it.
    setValue(
      "role",
      (next === "parent"
        ? "parent"
        : next === "teacher"
          ? "enseignant"
          : undefined) as AccountRequestValues["role"]
    );
    setValue("children", next === "parent" ? [EMPTY_CHILD] : []);
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    if (step === 1 && !window.matchMedia("(min-width: 48rem)").matches) {
      event.preventDefault();
      if (profile) void goToDetails();
      return;
    }
    void handleSubmit(onSubmit)(event);
  };

  const onSubmit = (values: AccountRequestValues) => {
    setError(null);
    startTransition(async () => {
      try {
        const check = await captcha.current?.take();
        if (typeof check !== "string") return setError(tAuth("captcha"));
        const result = await requestAccount(values, check, !!google);
        if ("error" in result && result.error) {
          setError(
            result.error === "captcha"
              ? tAuth("captcha")
              : t(`errors.${result.error}`)
          );
        }
        else setSentTo(values.email);
      } catch {
        setError(t("errors.unavailable"));
      }
    });
  };

  const inStep = (n: 1 | 2) => (step === n ? undefined : "max-md:hidden");

  if (sentTo) return <RequestSent email={sentTo} google={!!google} onDone={onDone} />;

  return (
    <div className="flex w-full flex-col gap-6 max-md:flex-1">
      <PhoneTopBar
        title={t("title")}
        onBack={step === 2 ? () => window.history.back() : undefined}
      />
      <div className="-mt-2 md:hidden">
        <div aria-hidden className="flex gap-1.5">
          <span className="h-1 flex-1 rounded-full bg-brand-ink" />
          <span className={cn("h-1 flex-1 rounded-full", step === 2 ? "bg-brand-ink" : "bg-input")} />
        </div>
        <h2 className="mt-6 text-[1.7rem] font-bold leading-tight tracking-[-0.02em]">
          {t(step === 1 ? "whoAreYou" : "detailsTitle")}
        </h2>
        <p role="status" className="mt-1 text-muted-foreground">
          {t("step", { step })}
        </p>
      </div>
      <div className="flex flex-col gap-2 max-md:hidden">
        <h2 className="text-[1.75rem] font-bold leading-tight tracking-[-0.03em] sm:text-[2.1rem]">
          {t("title")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      <form noValidate onSubmit={submit} className="flex flex-col gap-5 max-md:flex-1">
        {google ? (
          <p className={cn("flex items-center gap-3 rounded-2xl bg-brand-soft px-4 py-3 text-sm text-brand-ink", inStep(1))}>
            <Check aria-hidden className="size-5 shrink-0" />
            <span className="min-w-0">
              {tAuth("google.recognised")}
              <span className="block truncate font-semibold">{google.email}</span>
            </span>
          </p>
        ) : (
          features.google && <GoogleButton className={inStep(1)} />
        )}
        <fieldset className={inStep(1)}>
          <legend className="mb-2.5 text-sm font-semibold max-md:sr-only">{t("whoAreYou")}</legend>
          <div className="grid grid-cols-3 gap-2 max-md:grid-cols-1 max-md:gap-3 md:gap-3">
            {PROFILES.map(({ key, space, icon: Icon, chip }) => (
              <label
                key={key}
                className="group relative flex cursor-pointer flex-col items-center gap-2.5 rounded-2xl border-[1.5px] border-input bg-card px-1.5 py-4 text-center transition-all hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-sm has-checked:border-primary has-checked:bg-brand-soft has-focus-visible:ring-4 has-focus-visible:ring-primary/20 max-md:flex-row max-md:gap-4 max-md:rounded-3xl max-md:p-4 max-md:text-start max-md:hover:translate-y-0"
              >
                <input
                  type="radio"
                  name="profile"
                  className="peer sr-only"
                  checked={profile === key}
                  onChange={() => chooseProfile(key)}
                />
                <span className={cn("grid size-11 shrink-0 place-items-center rounded-2xl max-md:text-foreground!", chip)}>
                  <Icon aria-hidden className="size-5" />
                </span>
                <span className="text-xs font-semibold max-md:flex-1 max-md:text-base sm:text-sm">
                  {t(`profiles.${key}`)}
                  <span className="block text-sm font-normal text-muted-foreground md:hidden">
                    {tSpaces(`${space}.text`)}
                  </span>
                </span>
                <span className="absolute end-2 top-2 hidden size-4.5 place-items-center rounded-full bg-primary text-primary-foreground peer-checked:grid max-md:static max-md:size-6 max-md:bg-brand-ink">
                  <Check aria-hidden className="size-3" strokeWidth={3} />
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {profile && (
          <div key={profile} className="flex animate-in-up flex-col gap-5 max-md:flex-1 max-md:gap-6">
            {profile === "administration" && (
              <Choice
                className={inStep(1)}
                legend={t("function")}
                name="function"
                options={ADMINISTRATION_ROLES.filter((r) => r !== "intendant" || bursarOpen).map((r) => ({ value: r, label: tRoles(r) }))}
                value={ADMINISTRATION_ROLES.find((r) => r === role)}
                onChange={(r) => {
                  setValue("role", r);
                  clearErrors("role");
                }}
                error={message(errors.role)}
              />
            )}

            <div className={cn("grid gap-4 max-md:gap-6 sm:grid-cols-2", inStep(2))}>
              <Field id="signup-last-name" icon={User} label={t("lastName")} autoComplete="family-name" error={message(errors.last_name)} {...register("last_name")} />
              <Field id="signup-first-name" icon={User} label={t("firstName")} autoComplete="given-name" error={message(errors.first_name)} {...register("first_name")} />
              <Field id="signup-phone" icon={Phone} label={t("phone")} type="tel" autoComplete="tel" placeholder="6XX XX XX XX" error={message(errors.phone)} {...register("phone")} />
              <Field id="signup-email" icon={Mail} label={t("email")} type="email" autoComplete="email" readOnly={!!google} error={message(errors.email)} {...register("email")} />
            </div>

            {profile === "teacher" && (
              <Field className={inStep(1)} id="signup-subject" icon={BookOpen} label={t("subject")} placeholder={t("subjectPlaceholder")} error={message(errors.subject)} {...register("subject")} />
            )}

            {profile === "parent" && (
              <>
                <Choice
                  className={inStep(1)}
                  legend={t("relationship")}
                  name="relationship"
                  options={RELATIONSHIPS.map((r) => ({ value: r, label: t(`relationships.${r}`) }))}
                  value={relationship}
                  onChange={(r) => {
                    setValue("relationship", r);
                    clearErrors("relationship");
                  }}
                  error={message(errors.relationship)}
                />
                <div className={cn("flex flex-col gap-4 rounded-3xl bg-grad-soft p-4 max-md:gap-6 max-md:bg-none! max-md:p-0 sm:p-5", inStep(1))}>
                  <div>
                    <p className="text-sm font-semibold">{t("children")}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{t("childrenHint")}</p>
                  </div>
                  {children.map((child, i) => (
                    <div key={child.id} className="relative grid gap-4 max-md:gap-6 sm:grid-cols-2">
                      <Field id={`signup-matricule-${i}`} icon={Hash} label={t("matricule", { number: i + 1 })} autoComplete="off" error={message(errors.children?.[i]?.matricule)} {...register(`children.${i}.matricule`)} />
                      <Field id={`signup-dob-${i}`} icon={CalendarDays} label={t("dob")} type="date" error={message(errors.children?.[i]?.dob)} {...register(`children.${i}.dob`)} />
                      {children.length > 1 && (
                        <button
                          type="button"
                          aria-label={t("removeChild", { number: i + 1 })}
                          onClick={() => remove(i)}
                          className="absolute -top-2 end-0 grid size-8 place-items-center rounded-full text-muted-foreground outline-none hover:bg-destructive/10 hover:text-destructive focus-visible:ring-[3px] focus-visible:ring-ring/50"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      )}
                    </div>
                  ))}
                  {children.length < MAX_CHILDREN && (
                    <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => append(EMPTY_CHILD)}>
                      <Plus />
                      {t("addChild")}
                    </Button>
                  )}
                </div>
              </>
            )}

            {!google && (
              <div className={inStep(2)}>
                <PasswordField id="signup-password" label={t("password")} hint={t("passwordHint")} autoComplete="new-password" error={message(errors.password)} {...register("password")} />
              </div>
            )}

            <div aria-hidden className="absolute -left-[9999px]">
              <input tabIndex={-1} autoComplete="off" {...register("website")} />
            </div>

            <Turnstile ref={captcha} siteKey={features.turnstileKey} action="signup" className={inStep(2)} />
            {error && <ErrorBox>{error}</ErrorBox>}
            <Button type="submit" size="lg" className={cn("mt-auto md:hidden", inStep(1), PHONE_BUTTON)}>
              {t("next")}
            </Button>
            <Button type="submit" size="lg" disabled={isPending} className={cn("h-13 w-full text-base max-md:mt-auto", inStep(2), PHONE_BUTTON)}>
              {isPending ? tCommon("loading") : t("submit")}
              {!isPending && <ArrowRight className="max-md:hidden" />}
            </Button>
          </div>
        )}
        <p className="text-center text-xs text-muted-foreground">
          {profile ? t("approvalNote") : t("pupilNote")}
        </p>
        {(!profile || profile === "parent") && (
          <Link
            href="/login/code"
            className="-mt-2 self-center rounded-lg py-1.5 text-sm font-semibold text-brand-ink outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            {tAuth("code.link")}
          </Link>
        )}
      </form>
    </div>
  );
}
