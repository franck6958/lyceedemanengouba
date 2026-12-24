import { getFormatter, getTranslations } from "next-intl/server";
import { ChildAvatar } from "@/components/child-links";
import { LinkPending } from "@/components/link-pending";
import { navIcon } from "@/components/nav-icons";
import { PortalEmpty } from "@/components/portal-empty";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { getChildren, getChildSummary } from "@/lib/portal";

const LINKS = [
  { key: "results", icon: "grades" },
  { key: "timetable", icon: "timetable" },
  { key: "attendance", icon: "discipline" },
  { key: "fees", icon: "fees" },
] as const;

/** Relationships are stored as typed, in French or in English. */
const RELATIONSHIPS: Record<string, "mother" | "father" | "guardian"> = {
  mère: "mother",
  mother: "mother",
  père: "father",
  father: "father",
  tuteur: "guardian",
  tutrice: "guardian",
  guardian: "guardian",
};

export default async function MyChildrenPage() {
  const profile = await requireRole("parent");
  const [t, tSections, format, children] = await Promise.all([
    getTranslations("portal.children"),
    getTranslations("sections"),
    getFormatter(),
    getChildren(profile),
  ]);
  const summaries = await Promise.all(children.map(getChildSummary));

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-2xl border bg-grad-soft p-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {t("title")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("subtitle", { count: children.length })}
        </p>
      </section>

      {children.length === 0 && <PortalEmpty message={t("none")} />}

      <div className="grid gap-5 xl:grid-cols-2">
        {children.map((child, i) => {
          const summary = summaries[i];
          const relationship =
            RELATIONSHIPS[child.relationship.trim().toLowerCase()];
          const teacher = child.class?.mainTeacher;
          const details = [
            [t("matricule"), child.matricule],
            [
              t("dob"),
              child.dob
                ? format.dateTime(child.dob, { dateStyle: "long", timeZone: "UTC" })
                : "—",
            ],
            [
              t("section"),
              child.class ? tSections(child.class.section.code) : "—",
            ],
            [
              t("mainTeacher"),
              teacher ? `${teacher.lastName} ${teacher.firstName}` : "—",
            ],
            [
              t("relationship"),
              relationship ? t(relationship) : child.relationship,
            ],
          ];
          return (
            <article
              key={child.id}
              id={child.id}
              className="flex scroll-mt-24 flex-col gap-5 rounded-2xl border bg-card p-5 shadow-sm"
            >
              <div className="flex items-center gap-4">
                <ChildAvatar child={child} tone={i} />
                <div className="min-w-0">
                  <h2 className="text-lg font-bold tracking-tight">
                    {child.lastName} {child.firstName}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {child.class?.name ?? t("notEnrolled")}
                  </p>
                </div>
              </div>

              {summary && (
                <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl bg-muted/60 p-3">
                    <dt className="text-xs text-muted-foreground">
                      {t("average")}
                    </dt>
                    <dd className="mt-1 font-bold">
                      {summary.average === null
                        ? "—"
                        : `${format.number(summary.average, {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })} / 20`}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-muted/60 p-3">
                    <dt className="text-xs text-muted-foreground">
                      {t("absences")}
                    </dt>
                    <dd className="mt-1 font-bold">
                      {t("absenceDays", { count: summary.absences })}
                      {summary.unjustified > 0 && (
                        <span className="block text-xs font-medium text-destructive">
                          {t("unjustified", { count: summary.unjustified })}
                        </span>
                      )}
                      {summary.absenceHours > 0 && (
                        <span className="block text-xs font-medium text-muted-foreground">
                          {t("absenceHours", { hours: summary.absenceHours })}
                        </span>
                      )}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-muted/60 p-3">
                    <dt className="text-xs text-muted-foreground">
                      {t("balance")}
                    </dt>
                    <dd className="mt-1 font-bold">
                      {summary.totalDue === 0
                        ? "—"
                        : summary.balance > 0
                          ? `${format.number(summary.balance)} FCFA`
                          : t("paid")}
                    </dd>
                  </div>
                </dl>
              )}

              <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                {details.map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="font-medium">{value}</dd>
                  </div>
                ))}
              </dl>

              <div className="mt-auto flex flex-wrap gap-2">
                {LINKS.map(({ key, icon }) => {
                  const Icon = navIcon(icon);
                  return (
                    <Link
                      key={key}
                      href={`/me/${key}?child=${child.id}`}
                      className="inline-flex min-h-10 items-center gap-2 rounded-full border border-primary/65 px-4 text-sm font-semibold text-brand-ink transition-colors hover:bg-brand-soft"
                    >
                      <LinkPending>
                        <Icon className="size-4" />
                      </LinkPending>
                      {t(key)}
                    </Link>
                  );
                })}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
