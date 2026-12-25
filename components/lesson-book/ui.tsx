import type { ComponentProps, ReactNode } from "react";
import { useTranslations } from "next-intl";
import {
  BadgeCheck,
  CircleAlert,
  Clock,
  PenLine,
  Signature,
  UserX,
  type LucideIcon,
} from "lucide-react";
import type { SessionState } from "@/lib/lesson-book/rules";
import { cn } from "@/lib/utils";

const LOOKS: Record<SessionState, { icon: LucideIcon; look: string }> = {
  draft: {
    icon: PenLine,
    look: "bg-[var(--state-draft-soft)] text-[var(--state-draft)]",
  },
  signed: {
    icon: Signature,
    look: "bg-[var(--state-signed-soft)] text-[var(--state-signed)]",
  },
  visaed: {
    icon: BadgeCheck,
    look: "bg-[var(--state-visaed-soft)] text-[var(--state-visaed)]",
  },
  late: {
    icon: CircleAlert,
    look: "bg-[var(--state-late-soft)] text-[var(--state-late)]",
  },
  todo: { icon: PenLine, look: "border border-input text-foreground" },
  next: { icon: Clock, look: "border text-muted-foreground" },
  absent: { icon: UserX, look: "border text-muted-foreground" },
};

/** The state, always in words: colour alone says nothing to some readers. */
export function StateBadge({ state }: { state: SessionState }) {
  const t = useTranslations("lessonBook.states");
  const { icon: Icon, look } = LOOKS[state];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-sm font-semibold whitespace-nowrap",
        look
      )}
    >
      <Icon aria-hidden className="size-4" />
      {t(state)}
    </span>
  );
}

export function ToConfirm() {
  const t = useTranslations("lessonBook");
  return (
    <span className="inline-flex items-center rounded-md border border-[#8a5a00] bg-[#fff4d6] px-2 py-0.5 text-sm font-bold whitespace-nowrap text-[#6b4500] dark:border-[#f4b740] dark:bg-transparent dark:text-[#f4b740]">
      {t("toConfirm")}
    </span>
  );
}

export function Panel({
  title,
  action,
  className,
  children,
}: {
  title?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("rounded-lg border bg-card p-4 sm:p-5", className)}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Notice({
  tone = "info",
  children,
}: {
  tone?: "info" | "late" | "ok";
  children: ReactNode;
}) {
  return (
    <div
      role="status"
      className={cn(
        "rounded-lg border-l-4 px-4 py-3",
        tone === "info" && "border-[var(--state-signed)] bg-[var(--state-signed-soft)]",
        tone === "ok" && "border-[var(--state-visaed)] bg-[var(--state-visaed-soft)]",
        tone === "late" && "border-[var(--state-late)] bg-[var(--state-late-soft)]"
      )}
    >
      {children}
    </div>
  );
}

export function Field({
  label,
  hint,
  error,
  className,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <span className="font-semibold">{label}</span>
      {children}
      {hint && <span className="text-sm text-muted-foreground">{hint}</span>}
      {error && (
        <span role="alert" className="text-sm font-semibold text-destructive">
          {error}
        </span>
      )}
    </label>
  );
}

/** The phone's own list: long ones stay easy to use with a thumb. */
export function Select({ className, ...props }: ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "h-11 w-full min-w-0 rounded-lg border border-input bg-card px-3 outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25 disabled:opacity-60 aria-invalid:border-destructive",
        className
      )}
      {...props}
    />
  );
}

export function Meter({
  label,
  rate,
  detail,
}: {
  label: string;
  /** Null: nothing was due yet. */
  rate: number | null;
  detail: string;
}) {
  const percent = rate === null ? null : Math.round(rate * 100);
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="font-semibold">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">
        {percent === null ? "—" : `${percent} %`}
      </p>
      <div aria-hidden className="mt-2 h-2 overflow-hidden rounded-sm bg-muted">
        <div
          className="h-full bg-primary"
          style={{ width: `${Math.min(100, percent ?? 0)}%` }}
        />
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{detail}</p>
    </div>
  );
}
