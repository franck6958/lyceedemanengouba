import { getTranslations } from "next-intl/server";
import { ChildSwitcher } from "@/components/child-switcher";
import type { PortalStudent } from "@/lib/portal";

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
    <section className="relative overflow-hidden rounded-2xl bg-brand-gradient p-6 text-primary-foreground shadow-lg">
      <div aria-hidden className="absolute inset-0 bg-dots opacity-[0.15]" />
      <div className="relative flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          <p className="mt-1 text-sm text-primary-foreground/80">
            {active.lastName} {active.firstName} · {t("matricule")}{" "}
            {active.matricule}
          </p>
        </div>
        <ChildSwitcher students={students} activeId={active.id} />
      </div>
    </section>
  );
}
