import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getLocale, getTranslations } from "next-intl/server";
import type { Prisma } from "@/lib/generated/prisma/client";
import { IN_CLASS } from "@/lib/next-year";
import { prisma } from "@/lib/prisma";
import { requireRole, ADMIN_ROLES } from "@/lib/auth/session";
import { ClassReportCards } from "@/components/class-report-cards";
import { TermsManager } from "./terms-manager";
import { type EntryClass, GradeEntryPicker } from "./grade-entry-picker";
import { localName, periodName } from "@/lib/names";

export default async function GradesPage() {
  const profile = await requireRole("super_admin", "direction", "enseignant");

  const [t, tEntry, locale] = await Promise.all([
    getTranslations("terms"),
    getTranslations("gradeEntry"),
    getLocale(),
  ]);

  const currentYear = await prisma.schoolYear.findFirst({
    where: { establishmentId: profile.establishmentId, isCurrent: true },
  });

  const [sections, terms] = await Promise.all([
    prisma.section.findMany({
      where: { establishmentId: profile.establishmentId },
      orderBy: { code: "asc" },
    }),
    currentYear
      ? prisma.term.findMany({
          where: { schoolYearId: currentYear.id },
          include: {
            sequences: { orderBy: { order: "asc" } },
            section: true,
          },
          orderBy: { order: "asc" },
        })
      : Promise.resolve([]),
  ]);

  // A teacher enters grades for their own subjects, the direction for all.
  const isTeacher = profile.role === "enseignant";
  const thisYear = { schoolYearId: currentYear?.id ?? "" };
  const classFields = {
    id: true,
    name: true,
    section: { select: { code: true } },
    _count: { select: { enrollments: { where: IN_CLASS } } },
  } satisfies Prisma.ClassSelect;
  const pairs = isTeacher
    ? await prisma.staffAssignment.findMany({
        where: { staffId: profile.staffId ?? "", class: thisYear },
        select: { class: { select: classFields }, subject: true },
      })
    : await prisma.classSubject.findMany({
        where: { class: thisYear },
        select: { class: { select: classFields }, subject: true },
      });
  const entryClasses = new Map<string, EntryClass>();
  for (const { class: c, subject } of pairs) {
    const entry = entryClasses.get(c.id) ?? {
      id: c.id,
      name: c.name,
      section: c.section.code,
      students: c._count.enrollments,
      subjects: [],
    };
    entry.subjects.push({
      id: subject.id,
      name: localName(subject, locale),
    });
    entryClasses.set(c.id, entry);
  }
  const byName = (a: { name: string }, b: { name: string }) =>
    a.name.localeCompare(b.name, locale);
  const classes = [...entryClasses.values()].sort(byName);
  classes.forEach((c) => c.subjects.sort(byName));

  const gradeCounts = await prisma.grade.groupBy({
    by: ["classId", "subjectId", "sequenceId"],
    where: {
      classId: { in: classes.map((c) => c.id) },
      // The students of the grid: not those who have left.
      student: { enrollments: { some: { ...thisYear, ...IN_CLASS } } },
    },
    _count: true,
  });

  // Classes this teacher is the main teacher of.
  const mainClasses =
    profile.role === "enseignant" && profile.staffId && currentYear
      ? await prisma.class.findMany({
          where: { mainTeacherId: profile.staffId, schoolYearId: currentYear.id },
          orderBy: { name: "asc" },
        })
      : [];

  return (
    <div className="flex flex-col gap-6">
      {mainClasses.map((c) => (
        <ClassReportCards key={c.id} klass={c} />
      ))}
      {ADMIN_ROLES.includes(profile.role) && (
        <Card>
          <CardHeader>
            <CardTitle>{t("title")}</CardTitle>
            <CardDescription>{t("subtitle")}</CardDescription>
          </CardHeader>
          <CardContent>
            {currentYear ? (
              <TermsManager
                sections={(["FR", "EN"] as const).flatMap((code) =>
                  sections
                    .filter((s) => s.code === code)
                    .map((s) => ({
                      id: s.id,
                      code: s.code,
                      terms: terms
                        .filter((term) => term.sectionId === s.id)
                        .map(({ id, name, order, startsOn, sequences }) => ({
                          id,
                          startsOn: startsOn?.toISOString().slice(0, 10) ?? null,
                          name,
                          order,
                          sequences: sequences.map((seq) => ({
                            id: seq.id,
                            name: periodName(seq.name, locale),
                            order: seq.order,
                          })),
                        })),
                    }))
                )}
                schoolYear={{
                  id: currentYear.id,
                  start: currentYear.startDate.toISOString().slice(0, 10),
                  end: currentYear.endDate.toISOString().slice(0, 10),
                }}
              />
            ) : (
              <p className="text-sm text-muted-foreground">{t("noYear")}</p>
            )}
          </CardContent>
        </Card>
      )}
      <Card>
        <CardHeader>
          <CardTitle>{tEntry("title")}</CardTitle>
          <CardDescription>{tEntry("subtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          <GradeEntryPicker
            classes={classes}
            terms={terms.map((term) => ({
              id: term.id,
              name: term.name,
              section: term.section.code,
              sequences: term.sequences.map(({ id, name }) => ({ id, name })),
            }))}
            entered={Object.fromEntries(
              gradeCounts.map((g) => [
                `${g.classId}:${g.subjectId}:${g.sequenceId}`,
                g._count,
              ])
            )}
          />
        </CardContent>
      </Card>
    </div>
  );
}
