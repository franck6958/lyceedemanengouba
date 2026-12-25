import { getTranslations } from "next-intl/server";
import { Download } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireRole, INTERNAL_ROLES, REGISTRAR_ROLES } from "@/lib/auth/session";
import { NewStudentButton } from "./student-dialog";
import { StudentsBrowser } from "./students-browser";

export default async function StudentsPage() {
  const profile = await requireRole(...INTERNAL_ROLES);
  const { establishmentId } = profile;

  const [t, tExports, currentYear, studentsRaw, classesRaw] = await Promise.all(
    [
      getTranslations("students"),
      getTranslations("exports"),
      prisma.schoolYear.findFirst({
        where: { establishmentId, isCurrent: true },
        select: { id: true },
      }),
      prisma.student.findMany({
        where: { establishmentId },
        select: {
          id: true,
          matricule: true,
          firstName: true,
          lastName: true,
          dob: true,
          pob: true,
          gender: true,
          address: true,
          fatherName: true,
          motherName: true,
          photo: { select: { updatedAt: true } },
          enrollments: {
            where: { schoolYear: { isCurrent: true } },
            select: { classId: true },
          },
        },
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      }),
      prisma.class.findMany({
        where: { schoolYear: { establishmentId, isCurrent: true } },
        select: { id: true, name: true, section: { select: { code: true } } },
        orderBy: { name: "asc" },
      }),
    ]
  );

  const students = studentsRaw.map(({ enrollments, photo, ...student }) => ({
    ...student,
    photoVersion: photo?.updatedAt.getTime() ?? null,
    classId: enrollments[0]?.classId ?? null,
  }));
  const classes = classesRaw.map(({ section, ...c }) => ({
    ...c,
    section: section.code,
  }));
  const canManage = REGISTRAR_ROLES.includes(profile.role);

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-grad-soft p-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {t("title")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("count", { count: students.length })} ·{" "}
            {t("classCount", { count: classes.length })}
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2 max-sm:w-full">
            {/* Download endpoint (route handler), not a page — a plain anchor is correct. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/students/export"
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-primary/65 bg-card px-4 text-sm font-semibold whitespace-nowrap text-brand-ink transition-colors hover:bg-brand-soft max-sm:flex-1 max-sm:px-3"
            >
              <Download aria-hidden className="size-4 max-sm:hidden" />
              {tExports("excel")}
            </a>
            {currentYear && <NewStudentButton classes={classes} />}
          </div>
        )}
      </section>

      {!currentYear && (
        <p className="rounded-2xl border bg-card px-6 py-4 text-sm text-muted-foreground shadow-sm">
          {t("noYear")}
        </p>
      )}

      <StudentsBrowser
        students={students}
        classes={classes}
        canManage={canManage}
      />
    </div>
  );
}
