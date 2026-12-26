"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Eye, EyeOff, Lock, type LucideIcon } from "lucide-react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export function ErrorBox({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="alert"
      className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
    >
      {children}
    </p>
  );
}

type FieldProps = React.ComponentProps<"input"> & {
  id: string;
  label: string;
  icon?: LucideIcon;
  hint?: string;
  error?: string | null;
  /** Extra control at the end of the input. */
  action?: React.ReactNode;
};

/**
 * Labelled input with a leading icon; the wrapper carries the focus ring. On
 * phones the label sits on the outline and the icon goes, as in Material 3.
 */
export function Field({
  label,
  icon: Icon,
  hint,
  error,
  action,
  className,
  ...props
}: FieldProps) {
  const note = error ?? hint;
  return (
    <div className={cn("relative flex min-w-0 flex-col gap-2 max-md:gap-1", className)}>
      <Label
        htmlFor={props.id}
        className="max-md:absolute max-md:-top-2 max-md:start-3 max-md:z-10 max-md:max-w-[calc(100%-1.5rem)] max-md:bg-background max-md:px-1 max-md:text-[0.8rem] max-md:font-normal max-md:leading-4 max-md:text-muted-foreground"
      >
        {label}
      </Label>
      <div className="group/field flex h-12 items-center gap-2.5 rounded-2xl border-[1.5px] border-input bg-card px-3.5 transition-[border-color,box-shadow] focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/20 has-aria-invalid:border-destructive max-md:h-14 max-md:rounded-lg max-md:border max-md:border-muted-foreground max-md:bg-transparent">
        {Icon && (
          <Icon
            aria-hidden
            className="size-[1.15rem] shrink-0 text-muted-foreground transition-colors group-focus-within/field:text-primary max-md:hidden"
          />
        )}
        <input
          {...props}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? `${props.id}-note` : undefined}
          className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground/70 sm:text-[0.95rem] dark:scheme-dark"
        />
        {action}
      </div>
      {note && (
        <p
          id={`${props.id}-note`}
          className={cn(
            "text-xs max-md:px-3.5 max-md:text-[0.8rem]",
            error ? "text-destructive" : "text-muted-foreground"
          )}
        >
          {note}
        </p>
      )}
    </div>
  );
}

export function PasswordField(props: Omit<FieldProps, "icon" | "action" | "type">) {
  const t = useTranslations("auth");
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <Field
      {...props}
      icon={Lock}
      type={visible ? "text" : "password"}
      action={
        <button
          type="button"
          aria-label={t(visible ? "hidePassword" : "showPassword")}
          onClick={() => setVisible((v) => !v)}
          className="-me-1.5 grid size-9 shrink-0 max-md:-me-2.5 max-md:size-12 place-items-center rounded-xl text-muted-foreground outline-none transition-colors hover:bg-brand-soft hover:text-brand-ink focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <Icon className="size-[1.1rem]" />
        </button>
      }
    />
  );
}
