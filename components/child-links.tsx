import { getTranslations } from "next-intl/server";
import { ChevronRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { PortalEmpty } from "@/components/portal-empty";
import { chipTone } from "@/lib/chip-tone";
import type { Child } from "@/lib/portal";
import { cn } from "@/lib/utils";

export function ChildAvatar({ child, tone }: { child: Child; tone: number }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-12 shrink-0 place-items-center rounded-full text-sm font-bold",
        chipTone(tone)
      )}
    >
      {`${child.firstName.charAt(0)}${child.lastName.charAt(0)}`.toUpperCase()}
    </span>
  );
}

/** The parent's children on the dashboard, each leading to its record. */
export async function ChildLinks({ items }: { items: Child[] }) {
  const t = await getTranslations("portal.children");
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="text-xl font-bold tracking-tight">{t("title")}</h2>
        {items.length > 0 && (
          <Link
            href="/me/children"
            className="text-sm font-semibold text-brand-ink hover:underline"
          >
            {t("seeAll")}
          </Link>
        )}
      </div>
      {items.length === 0 ? (
        <PortalEmpty message={t("none")} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((child, i) => (
            <Link
              key={child.id}
              href={`/me/children#${child.id}`}
              className="group flex items-center gap-4 rounded-2xl border bg-card p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md"
            >
              <ChildAvatar child={child} tone={i} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold tracking-tight">
                  {child.lastName} {child.firstName}
                </span>
                <span className="block truncate text-sm text-muted-foreground">
                  {child.class?.name ?? t("notEnrolled")}
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground/40 transition-colors group-hover:text-primary" />
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
