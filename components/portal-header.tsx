import { getTranslations } from "next-intl/server";
import { ChildAvatar } from "@/components/child-links";
import { ChildSwitcher } from "@/components/child-switcher";
import type { PortalStudent } from "@/lib/portal";

/** What the page is about, whose it is, and the way to the other children. */
export async function PortalHeader({
  title,
  students,
  active,
}: {
  title: string;
  students: PortalStudent[];
  active: PortalStudent;
}) {
  const t = await getTranslations("portal");

  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-4 shadow-sm sm:p-5 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
      <div className="flex min-w-0 items-center gap-4">
        <ChildAvatar
          child={active}
          tone={students.findIndex((s) => s.id === active.id)}
        />
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
            {title}
          </h1>
          <p className="text-sm font-semibold">
            {active.lastName} {active.firstName}
          </p>
          <p className="text-sm text-muted-foreground">
            {[active.className, `${t("matricule")} ${active.matricule}`]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </div>
      <ChildSwitcher students={students} activeId={active.id} />
    </section>
  );
}
