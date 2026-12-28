import { getLocale, getTranslations } from "next-intl/server";
import { BookOpenCheck, ChevronRight } from "lucide-react";
import { KindIcon } from "@/components/briefcase/ui";
import { EmptyState } from "@/components/empty-state";
import { PortalEmpty } from "@/components/portal-empty";
import { PortalHeader } from "@/components/portal-header";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { getSharedCourses } from "@/lib/briefcase/queries";
import { resolvePortalContext } from "@/lib/portal";

/** The courses the teachers share with the class, subject by subject. */
export default async function SharedCoursesPage({
  searchParams,
}: {
  searchParams: Promise<{ child?: string }>;
}) {
  const profile = await requireRole("eleve", "parent");
  const { child } = await searchParams;
  const [t, tPortal, locale, { students, active }] = await Promise.all([
    getTranslations("briefcase"),
    getTranslations("portal"),
    getLocale(),
    resolvePortalContext(profile, child),
  ]);
  if (!active) return <PortalEmpty message={tPortal("noChildren")} />;
  const courses = active.classId
    ? await getSharedCourses(active.classId, locale)
    : [];
  const subjects = [...new Set(courses.map((c) => c.subject))].sort((a, b) =>
    (a ?? "\uffff").localeCompare(b ?? "\uffff", locale)
  );

  return (
    <div className="flex flex-col gap-6 text-sm">
      <PortalHeader title={t("sharedTitle")} students={students} active={active} />
      {courses.length === 0 ? (
        <EmptyState
          icon={BookOpenCheck}
          title={t("noSharedTitle")}
          text={t("noShared")}
        />
      ) : (
        subjects.map((subject) => (
          <section key={subject ?? ""} className="flex flex-col gap-3">
            <h2 className="text-lg font-bold tracking-tight">
              {subject ?? t("otherSubject")}
            </h2>
            <ul className="grid gap-3 lg:grid-cols-2">
              {courses
                .filter((c) => c.subject === subject)
                .map((c) => (
                  <li key={c.id} className="min-w-0">
                    <Link
                      href={`/me/courses/${c.id}${profile.role === "parent" ? `?child=${active.id}` : ""}`}
                      className="flex h-full items-center gap-3 rounded-2xl border bg-card p-4 shadow-sm outline-none transition-shadow hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    >
                      <KindIcon kind={c.kind} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-bold wrap-anywhere">{c.title}</span>
                        <span className="block text-muted-foreground">
                          {[
                            c.teacher,
                            c.kind === "office"
                              ? t("officeFile")
                              : t("pages", { count: c.pages }),
                          ].join(" · ")}
                        </span>
                      </span>
                      <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground rtl:rotate-180" />
                    </Link>
                  </li>
                ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
