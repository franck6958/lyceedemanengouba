import { getTranslations } from "next-intl/server";
import { Download } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireRole, INTERNAL_ROLES, ADMIN_ROLES } from "@/lib/auth/session";
import { canViewClassCards } from "@/lib/school-cards";
import { visibleClasses, visibleStudents } from "@/lib/student-access";
import { studentPhotoUrl } from "@/lib/student-photo";
import { NewStudentButton } from "./student-dialog";
import { StudentsBrowser } from "./students-browser";

export default async function StudentsPage() {
  const profile = await requireRole(...INTERNAL_ROLES);
  const { establishmentId } = profile;

  const [t, tExports, tDiscipline, currentYear, studentsRaw, classesRaw] = await Promise.all(
    [
      getTranslations("students"),
      getTranslations("exports"),
      getTranslations("discipline"),
      prisma.schoolYear.findFirst({
        where: { establishmentId, isCurrent: true },
        select: { id: true },
      }),
      prisma.student.findMany({
        where: visibleStudents(profile),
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
        where: { ...visibleClasses(profile), schoolYear: { isCurrent: true } },
        select: {
          id: true,
          name: true,
          mainTeacherId: true,
          section: { select: { code: true } },
        },
        orderBy: { name: "asc" },
      }),
    ]
  );

  const classesById = new Map(classesRaw.map((c) => [c.id, c]));
  const students = studentsRaw.map(({ enrollments, photo, ...student }) => {
    const classId = enrollments[0]?.classId ?? null;
    const photoVersion = photo?.updatedAt.getTime() ?? null;
    const klass = classId ? classesById.get(classId) : null;
    return {
      ...student,
      photoVersion,
      photoUrl:
        photoVersion === null ||
        canViewClassCards(profile, klass ?? { mainTeacherId: null })
          ? studentPhotoUrl({ ...student, photoVersion })
          : null,
      classId,
    };
  });
  const classes = classesRaw.map(({ id, name, section }) => ({
    id,
    name,
    section: section.code,
  }));
  const canManage = ADMIN_ROLES.includes(profile.role);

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
        noClass={profile.role === "enseignant" ? tDiscipline("noClassTeacher") : undefined}
      />
    </div>
  );
}
