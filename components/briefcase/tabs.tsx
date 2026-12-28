import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/** The two sides of the briefcase. */
export function BriefcaseTabs({ current }: { current: "courses" | "exams" }) {
  const t = useTranslations("exams");
  return (
    <nav
      aria-label={t("tabs")}
      className="grid w-full grid-cols-2 gap-1 rounded-2xl border bg-card p-1 text-sm shadow-sm sm:max-w-md"
    >
      {(
        [
          ["courses", "/briefcase"],
          ["exams", "/briefcase/exams"],
        ] as const
      ).map(([tab, href]) => (
        <Link
          key={tab}
          href={href}
          aria-current={tab === current ? "page" : undefined}
          className={cn(
            "flex min-h-11 items-center justify-center rounded-xl px-3 font-semibold outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
            tab === current
              ? "bg-brand-soft text-brand-ink"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          {t(tab)}
        </Link>
      ))}
    </nav>
  );
}
