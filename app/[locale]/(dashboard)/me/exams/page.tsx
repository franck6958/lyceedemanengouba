import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ChevronRight, ClipboardCheck, FileCheck } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PortalEmpty } from "@/components/portal-empty";
import { PortalHeader } from "@/components/portal-header";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { getFamilyExams } from "@/lib/briefcase/exam-queries";
import { resolvePortalContext } from "@/lib/portal";

/** The evaluations the teachers sent to the parents of one child. */
export default async function FamilyExamsPage({
  searchParams,
}: {
  searchParams: Promise<{ child?: string }>;
}) {
  const profile = await requireRole("parent");
  const { child } = await searchParams;
  const [t, tPortal, format, locale, { students, active }] = await Promise.all([
    getTranslations("exams"),
    getTranslations("portal"),
    getFormatter(),
    getLocale(),
    resolvePortalContext(profile, child),
  ]);
  if (!active) return <PortalEmpty message={tPortal("noChildren")} />;
  const exams = await getFamilyExams(active.id, locale);
  return (
    <div className="flex flex-col gap-6 text-sm">
      <PortalHeader title={t("familyTitle")} students={students} active={active} />
      {exams.length === 0 ? (
        <EmptyState icon={ClipboardCheck} title={t("noneTitle")} text={t("none")} />
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {exams.map((e) => (
            <li key={e.id} className="min-w-0">
              <Link
                href={`/me/exams/${e.id}?child=${active.id}`}
                className="flex h-full items-center gap-3 rounded-2xl border bg-card p-4 shadow-sm outline-none transition-shadow hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl chip-aqua">
                  <FileCheck className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold wrap-anywhere">
                    {e.subject} · {e.title}
                  </span>
                  <span className="block text-muted-foreground">
                    {t("heldOn", {
                      day: format.dateTime(new Date(e.heldOn), {
                        day: "numeric",
                        month: "long",
                        timeZone: "UTC",
                      }),
                    })}
                  </span>
                </span>
                {!e.read && (
                  <span className="shrink-0 rounded-full chip-mint px-2.5 py-1 text-xs font-bold text-foreground!">
                    {t("new")}
                  </span>
                )}
                <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
