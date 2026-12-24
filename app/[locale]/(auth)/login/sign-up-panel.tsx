"use client";

import { useState, useTransition } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import {
  ArrowRight,
  BookOpen,
  Building2,
  CalendarDays,
  Check,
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
import {
  ADMINISTRATION_ROLES,
  MAX_CHILDREN,
  RELATIONSHIPS,
  accountRequestSchema,
  type AccountRequestValues,
} from "@/lib/validation/account-request";
import { cn } from "@/lib/utils";
import { ErrorBox, Field, PasswordField } from "./fields";
import { requestAccount } from "./signup-actions";

const PROFILES = [
  { key: "parent", icon: Users, chip: "chip-lavender" },
  { key: "teacher", icon: GraduationCap, chip: "chip-mint" },
  { key: "administration", icon: Building2, chip: "chip-aqua" },
] as const;
type Profile = (typeof PROFILES)[number]["key"];

const FIELD_ERRORS = ["required", "email", "phone", "weak", "mismatch"] as const;
const EMPTY_CHILD = { matricule: "", dob: "" };

/** Radio buttons drawn as pills. */
function Choice<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  error,
}: {
  legend: string;
  name: string;
  options: { value: T; label: string }[];
  value: T | undefined;
  onChange: (value: T) => void;
  error?: string | null;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium leading-none">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={o.value}
            className="flex min-h-10 cursor-pointer items-center rounded-full border-[1.5px] border-input bg-card px-4 text-sm font-medium transition-colors hover:border-primary/60 has-checked:border-primary has-checked:bg-brand-soft has-checked:text-brand-ink has-focus-visible:ring-4 has-focus-visible:ring-primary/20"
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

function RequestSent({ email, onDone }: { email: string; onDone: () => void }) {
  const t = useTranslations("auth.signup");
  return (
    <div role="status" className="flex flex-col items-center gap-4 text-center">
      <span className="preview-pop grid size-20 place-items-center rounded-full bg-grad-brand text-white shadow-lg dark:text-[#140f22]">
        <Check className="size-9" strokeWidth={3} />
      </span>
      <h2 className="text-[1.75rem] font-bold tracking-[-0.03em]">{t("sentTitle")}</h2>
      <p className="text-balance text-sm text-muted-foreground">{t("sentText")}</p>
      <p className="max-w-full truncate rounded-full bg-brand-soft px-4 py-2 text-sm font-semibold text-brand-ink">
        {email}
      </p>
      <Button size="lg" variant="outline" onClick={onDone} className="mt-2">
        {t("backToSignIn")}
      </Button>
    </div>
  );
}

export function SignUpPanel({ onDone }: { onDone: () => void }) {
  const t = useTranslations("auth.signup");
  const tRoles = useTranslations("roles");
  const tCommon = useTranslations("common");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const {
    register,
    control,
    handleSubmit,
    setValue,
    clearErrors,
    formState: { errors },
  } = useForm<AccountRequestValues>({
    resolver: zodResolver(accountRequestSchema),
    defaultValues: {
      last_name: "",
      first_name: "",
      email: "",
      phone: "",
      password: "",
      confirm_password: "",
      subject: "",
      children: [],
      website: "",
    },
  });
  const { fields: children, append, remove } = useFieldArray({ control, name: "children" });
  const role = useWatch({ control, name: "role" });
  const relationship = useWatch({ control, name: "relationship" });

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

  const onSubmit = (values: AccountRequestValues) => {
    setError(null);
    startTransition(async () => {
      try {
        const result = await requestAccount(values);
        if ("error" in result && result.error) setError(t(`errors.${result.error}`));
        else setSentTo(values.email);
      } catch {
        setError(t("errors.unavailable"));
      }
    });
  };

  if (sentTo) return <RequestSent email={sentTo} onDone={onDone} />;

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h2 className="text-[1.75rem] font-bold leading-tight tracking-[-0.03em] sm:text-[2.1rem]">
          {t("title")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
        <fieldset>
          <legend className="mb-2.5 text-sm font-semibold">{t("whoAreYou")}</legend>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {PROFILES.map(({ key, icon: Icon, chip }) => (
              <label
                key={key}
                className="group relative flex cursor-pointer flex-col items-center gap-2.5 rounded-2xl border-[1.5px] border-input bg-card px-1.5 py-4 text-center transition-all hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-sm has-checked:border-primary has-checked:bg-brand-soft has-focus-visible:ring-4 has-focus-visible:ring-primary/20"
              >
                <input
                  type="radio"
                  name="profile"
                  className="peer sr-only"
                  checked={profile === key}
                  onChange={() => chooseProfile(key)}
                />
                <span className={cn("grid size-11 place-items-center rounded-2xl", chip)}>
                  <Icon aria-hidden className="size-5" />
                </span>
                <span className="text-xs font-semibold sm:text-sm">{t(`profiles.${key}`)}</span>
                <span className="absolute right-2 top-2 hidden size-4.5 place-items-center rounded-full bg-primary text-primary-foreground peer-checked:grid">
                  <Check aria-hidden className="size-3" strokeWidth={3} />
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {profile && (
          <div key={profile} className="flex animate-in-up flex-col gap-5">
            {profile === "administration" && (
              <Choice
                legend={t("function")}
                name="function"
                options={ADMINISTRATION_ROLES.map((r) => ({ value: r, label: tRoles(r) }))}
                value={ADMINISTRATION_ROLES.find((r) => r === role)}
                onChange={(r) => {
                  setValue("role", r);
                  clearErrors("role");
                }}
                error={message(errors.role)}
              />
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="signup-last-name" icon={User} label={t("lastName")} autoComplete="family-name" error={message(errors.last_name)} {...register("last_name")} />
              <Field id="signup-first-name" icon={User} label={t("firstName")} autoComplete="given-name" error={message(errors.first_name)} {...register("first_name")} />
              <Field id="signup-phone" icon={Phone} label={t("phone")} type="tel" autoComplete="tel" placeholder="6XX XX XX XX" error={message(errors.phone)} {...register("phone")} />
              <Field id="signup-email" icon={Mail} label={t("email")} type="email" autoComplete="email" error={message(errors.email)} {...register("email")} />
            </div>

            {profile === "teacher" && (
              <Field id="signup-subject" icon={BookOpen} label={t("subject")} placeholder={t("subjectPlaceholder")} error={message(errors.subject)} {...register("subject")} />
            )}

            {profile === "parent" && (
              <>
                <Choice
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
                <div className="flex flex-col gap-4 rounded-3xl bg-grad-soft p-4 sm:p-5">
                  <div>
                    <p className="text-sm font-semibold">{t("children")}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{t("childrenHint")}</p>
                  </div>
                  {children.map((child, i) => (
                    <div key={child.id} className="relative grid gap-4 sm:grid-cols-2">
                      <Field id={`signup-matricule-${i}`} icon={Hash} label={t("matricule", { number: i + 1 })} autoComplete="off" error={message(errors.children?.[i]?.matricule)} {...register(`children.${i}.matricule`)} />
                      <Field id={`signup-dob-${i}`} icon={CalendarDays} label={t("dob")} type="date" error={message(errors.children?.[i]?.dob)} {...register(`children.${i}.dob`)} />
                      {children.length > 1 && (
                        <button
                          type="button"
                          aria-label={t("removeChild", { number: i + 1 })}
                          onClick={() => remove(i)}
                          className="absolute -top-2 right-0 grid size-8 place-items-center rounded-full text-muted-foreground outline-none hover:bg-destructive/10 hover:text-destructive focus-visible:ring-[3px] focus-visible:ring-ring/50"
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

            <div className="grid gap-4 sm:grid-cols-2">
              <PasswordField id="signup-password" label={t("password")} hint={t("passwordHint")} autoComplete="new-password" error={message(errors.password)} {...register("password")} />
              <PasswordField id="signup-confirm" label={t("confirmPassword")} autoComplete="new-password" error={message(errors.confirm_password)} {...register("confirm_password")} />
            </div>

            <div aria-hidden className="absolute -left-[9999px]">
              <input tabIndex={-1} autoComplete="off" {...register("website")} />
            </div>

            {error && <ErrorBox>{error}</ErrorBox>}
            <Button type="submit" size="lg" disabled={isPending} className="h-13 w-full text-base">
              {isPending ? tCommon("loading") : t("submit")}
              {!isPending && <ArrowRight />}
            </Button>
          </div>
        )}
        <p className="text-center text-xs text-muted-foreground">
          {profile ? t("approvalNote") : t("pupilNote")}
        </p>
      </form>
    </div>
  );
}
