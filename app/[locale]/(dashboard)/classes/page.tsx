import { getLocale, getTranslations } from "next-intl/server";
import { CalendarRange } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { IN_CLASS } from "@/lib/next-year";
import { prisma } from "@/lib/prisma";
import { visibleClasses } from "@/lib/student-access";
import { requireRole, ADMIN_ROLES } from "@/lib/auth/session";
import { ClassesBrowser } from "./classes-browser";
import { localName } from "@/lib/names";

export default async function ClassesPage() {
  const profile = await requireRole(
    "super_admin",
    "direction",
    "enseignant",
    "censeur"
  );
  const { establishmentId } = profile;

  const locale = await getLocale();
  const canManage = ADMIN_ROLES.includes(profile.role);
  const [t, tNext, tDiscipline, currentYear, sections, classes, subjects] =
    await Promise.all([
      getTranslations("classes"),
      getTranslations("nextYear"),
      getTranslations("discipline"),
      prisma.schoolYear.findFirst({
        where: { establishmentId, isCurrent: true },
        select: { label: true },
      }),
      prisma.section.findMany({
        where: { establishmentId },
        select: { id: true, code: true },
      }),
      prisma.class.findMany({
        where: { ...visibleClasses(profile), schoolYear: { isCurrent: true } },
        select: {
          id: true,
          name: true,
          level: true,
          capacity: true,
          section: { select: { code: true } },
          mainTeacher: { select: { firstName: true, lastName: true } },
          _count: {
            select: {
              classSubjects: true,
              enrollments: { where: IN_CLASS },
            },
          },
        },
        orderBy: { name: "asc" },
      }),
      prisma.subject.findMany({
        where: { establishmentId },
        select: {
          id: true,
          nameFr: true,
          nameEn: true,
          section: { select: { code: true } },
          _count: {
            select: {
              classSubjects: {
                where: { class: { schoolYear: { isCurrent: true } } },
              },
            },
          },
        },
        orderBy: locale === "en" ? { nameEn: "asc" } : { nameFr: "asc" },
      }),
    ]);

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-grad-soft p-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {t("title")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {[
              currentYear && t("year", { year: currentYear.label }),
              t("classCount", { count: classes.length }),
              t("subjectCount", { count: subjects.length }),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        {canManage && currentYear && (
          <Button asChild variant="outline">
            <Link href="/classes/next-year">
              <CalendarRange />
              {tNext("link")}
            </Link>
          </Button>
        )}
      </section>

      <ClassesBrowser
        sections={sections}
        classes={classes.map(({ section, mainTeacher, _count, ...c }) => ({
          ...c,
          section: section.code,
          mainTeacher:
            mainTeacher && `${mainTeacher.lastName} ${mainTeacher.firstName}`,
          students: _count.enrollments,
          subjects: _count.classSubjects,
        }))}
        subjects={subjects.map(({ id, nameFr, nameEn, section, _count }) => ({
          id,
          name: localName({ nameFr, nameEn }, locale),
          otherName: locale === "fr" ? nameEn : nameFr,
          section: section.code,
          classes: _count.classSubjects,
        }))}
        canManage={canManage}
        hasYear={!!currentYear}
        noClass={profile.role === "enseignant" ? tDiscipline("noClassTeacher") : undefined}
      />
    </div>
  );
}
