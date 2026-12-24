import { getTranslations } from "next-intl/server";
import { ArrowLeft, type LucideIcon } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { LinkPending } from "@/components/link-pending";

/** Whose timetable the staff is looking at, and the way back to the list. */
export async function TimetableHeader({
  icon: Icon,
  title,
  subtitle,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
}) {
  const t = await getTranslations("timetable");

  return (
    <div className="flex flex-col gap-3">
      <Link
        href="/timetable"
        className="inline-flex items-center gap-1.5 self-start py-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <LinkPending>
          <ArrowLeft aria-hidden className="size-4" />
        </LinkPending>
        {t("back")}
      </Link>
      <section className="flex items-center gap-4 rounded-2xl border bg-grad-soft p-5 sm:p-6">
        <span
          aria-hidden
          className="grid size-12 shrink-0 place-items-center rounded-2xl bg-card text-brand-ink shadow-sm"
        >
          <Icon className="size-6" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-brand-ink">{t("one")}</p>
          <h1 className="text-xl font-bold tracking-tight wrap-break-word sm:text-2xl">
            {title}
          </h1>
          {subtitle && (
            <p className="text-sm text-muted-foreground">{subtitle}</p>
          )}
        </div>
      </section>
    </div>
  );
}
