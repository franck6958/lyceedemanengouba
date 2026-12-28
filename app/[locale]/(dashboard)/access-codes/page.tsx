import { getTranslations } from "next-intl/server";
import { PortalEmpty } from "@/components/portal-empty";
import { getClassCodeRows, getCodeClasses } from "@/lib/access-codes";
import { requireRole } from "@/lib/auth/session";
import { AccessCodesHelp } from "./access-codes-help";
import { CodesBrowser } from "./codes-browser";

/** Codes that let pupils and parents open their accounts by themselves. */
export default async function AccessCodesPage({
  searchParams,
}: {
  searchParams: Promise<{ class?: string | string[] }>;
}) {
  const profile = await requireRole(
    "super_admin",
    "direction",
    "censeur",
    "enseignant"
  );
  const [t, { class: asked }, classes] = await Promise.all([
    getTranslations("accessCodes"),
    searchParams,
    getCodeClasses(profile),
  ]);
  // Only among the classes the user may see.
  const klass = classes.find((c) => c.id === asked) ?? classes[0];

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-2xl border bg-grad-soft p-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {t("title")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
        {klass && (
          <div className="mt-4">
            <AccessCodesHelp />
          </div>
        )}
      </section>
      {klass ? (
        <CodesBrowser
          key={klass.id}
          classes={classes.map((c) => ({
            id: c.id,
            name: c.name,
            section: c.section.code,
          }))}
          classId={klass.id}
          level={klass.level}
          levelClasses={classes.filter((c) => c.level === klass.level).length}
          rows={await getClassCodeRows(klass.id)}
        />
      ) : (
        <PortalEmpty
          message={t(profile.role === "enseignant" ? "notMainTeacher" : "noClass")}
        />
      )}
    </div>
  );
}
