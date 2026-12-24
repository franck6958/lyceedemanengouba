"use client";

import { useTranslations } from "next-intl";
import { LinkPending } from "@/components/link-pending";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

type SwitcherStudent = { id: string; firstName: string; lastName: string };

/** One button per child: every choice is visible and takes a single tap. */
export function ChildSwitcher({
  students,
  activeId,
}: {
  students: SwitcherStudent[];
  activeId: string;
}) {
  const t = useTranslations("portal");
  const pathname = usePathname();

  // Nothing to switch when a student sees only themselves / a single child.
  if (students.length <= 1) return null;

  return (
    <nav aria-label={t("switchChild")} className="min-w-0 lg:max-w-[60%]">
      <ul className="flex flex-wrap gap-2 lg:justify-end">
        {students.map((s) => {
          const isActive = s.id === activeId;
          return (
            <li key={s.id} className="min-w-0 flex-1 sm:flex-none">
              <Link
                href={`${pathname}?child=${s.id}`}
                replace
                scroll={false}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center justify-center gap-2 rounded-full border px-4 py-1.5 text-center text-sm font-semibold transition-colors",
                  isActive
                    ? "border-primary/65 bg-brand-soft text-brand-ink"
                    : "text-muted-foreground hover:border-primary/65 hover:text-foreground"
                )}
              >
                <LinkPending>{null}</LinkPending>
                {s.lastName} {s.firstName}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
