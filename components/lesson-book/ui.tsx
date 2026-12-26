import type { ComponentProps, ReactNode } from "react";
import { useTranslations } from "next-intl";
import {
  BadgeCheck,
  ChevronDown,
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
    look: "bg-muted text-muted-foreground",
  },
  signed: {
    icon: Signature,
    look: "bg-brand-soft text-brand-ink",
  },
  visaed: {
    icon: BadgeCheck,
    look: "bg-success/10 text-success",
  },
  late: {
    icon: CircleAlert,
    look: "bg-destructive/10 text-destructive",
  },
  todo: { icon: PenLine, look: "bg-warning/10 text-warning" },
  next: { icon: Clock, look: "bg-muted text-muted-foreground" },
  absent: { icon: UserX, look: "bg-muted text-muted-foreground" },
};

/** The state, always in words: colour alone says nothing to some readers. */
export function StateBadge({ state }: { state: SessionState }) {
  const t = useTranslations("lessonBook.states");
  const { icon: Icon, look } = LOOKS[state];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        look
      )}
    >
      <Icon aria-hidden className="size-3" />
      {t(state)}
    </span>
  );
}

export function ToConfirm() {
  const t = useTranslations("lessonBook");
  return (
    <span className="inline-flex items-center rounded-full bg-warning/10 px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-warning">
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
    <section className={cn("rounded-2xl border bg-card p-5 shadow-sm", className)}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold">{title}</h2>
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
        "rounded-2xl border px-4 py-3",
        tone === "info" && "border-primary/30 bg-brand-soft",
        tone === "ok" && "border-success/30 bg-success/10",
        tone === "late" && "border-destructive/30 bg-destructive/10"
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
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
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
    <span className="relative block min-w-0">
      <select
        className={cn(
          "h-10 w-full min-w-0 appearance-none truncate rounded-[0.875rem] border border-input bg-card pr-9 pl-3.5 text-base shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25 disabled:opacity-50 aria-invalid:border-destructive md:text-sm",
          className
        )}
        {...props}
      />
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </span>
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
    <div className="rounded-2xl border bg-card p-5 shadow-sm">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">
        {percent === null ? "—" : `${percent} %`}
      </p>
      <div aria-hidden className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-grad-brand"
          style={{ width: `${Math.min(100, percent ?? 0)}%` }}
        />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{detail}</p>
    </div>
  );
}
