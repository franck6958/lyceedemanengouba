import { getFormatter, getTranslations } from "next-intl/server";
import {
  Cake,
  GraduationCap,
  HeartHandshake,
  IdCard,
  Languages,
  type LucideIcon,
} from "lucide-react";
import { ChildAvatar } from "@/components/child-links";
import { PosterConsent } from "@/components/poster-consent";
import { PortalEmpty } from "@/components/portal-empty";
import { Badge } from "@/components/ui/badge";
import { requireRole } from "@/lib/auth/session";
import { getChildren } from "@/lib/portal";
import { NewCodeButton } from "@/components/new-code-button";
import { StudentFigures } from "../../dashboard/home-parts";
import { AddChild } from "./add-child";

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
  const [t, tCodes, tSections, format, children] = await Promise.all([
    getTranslations("portal.children"),
    getTranslations("accessCodes"),
    getTranslations("sections"),
    getFormatter(),
    getChildren(profile),
  ]);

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

      {children.map((child, i) => {
        const relationship =
          RELATIONSHIPS[child.relationship.trim().toLowerCase()];
        const teacher = child.class?.mainTeacher;
        const details: { icon: LucideIcon; label: string; value: string }[] = [
          { icon: IdCard, label: t("matricule"), value: child.matricule },
          {
            icon: Cake,
            label: t("dob"),
            value: child.dob
              ? format.dateTime(child.dob, { dateStyle: "long", timeZone: "UTC" })
              : "—",
          },
          {
            icon: Languages,
            label: t("section"),
            value: child.class ? tSections(child.class.section.code) : "—",
          },
          {
            icon: GraduationCap,
            label: t("mainTeacher"),
            value: teacher ? `${teacher.lastName} ${teacher.firstName}` : "—",
          },
          {
            icon: HeartHandshake,
            label: t("relationship"),
            value: relationship ? t(relationship) : child.relationship,
          },
        ];
        return (
          <article
            key={child.id}
            id={child.id}
            className="scroll-mt-24 overflow-hidden rounded-2xl border bg-card shadow-sm"
          >
            <div className="flex items-center gap-4 border-b p-4 sm:px-6 sm:py-5">
              <ChildAvatar child={child} tone={i} />
              <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <h2 className="min-w-0 text-lg font-bold tracking-tight break-words sm:text-xl">
                  {child.lastName} {child.firstName}
                </h2>
                <Badge
                  variant={child.class ? "default" : "secondary"}
                  className="px-3 py-1"
                >
                  {child.class?.name ?? t("notEnrolled")}
                </Badge>
              </div>
            </div>

            <div className="flex flex-col gap-6 p-4 sm:p-6">
              <StudentFigures student={child} query={`?child=${child.id}`} />

              <dl className="grid grid-cols-2 gap-x-4 gap-y-4 sm:gap-x-6 lg:grid-cols-3 xl:grid-cols-5">
                {details.map(({ icon: Icon, label, value }) => (
                  <div key={label} className="flex min-w-0 items-start gap-3">
                    <Icon
                      aria-hidden
                      className="mt-0.5 size-4 shrink-0 text-brand-ink"
                    />
                    <div className="min-w-0">
                      <dt className="text-xs text-muted-foreground">{label}</dt>
                      <dd className="mt-0.5 text-sm font-semibold break-words">
                        {value}
                      </dd>
                    </div>
                  </div>
                ))}
              </dl>

              {child.class && (
                <section className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl bg-muted/60 px-4 py-3.5">
                  <div className="min-w-0 flex-1 basis-44">
                    <h3 className="text-sm font-bold">{tCodes("childTitle")}</h3>
                    <p className="text-sm text-muted-foreground">
                      {tCodes("childText")}
                    </p>
                  </div>
                  <NewCodeButton
                    studentId={child.id}
                    name={`${child.lastName} ${child.firstName}`}
                    kind="pupil"
                    label={tCodes("newCode")}
                  />
                </section>
              )}
              <PosterConsent studentId={child.id} consent={child.posterConsent} />
            </div>
          </article>
        );
      })}

      {profile.guardianId && <AddChild />}
    </div>
  );
}
