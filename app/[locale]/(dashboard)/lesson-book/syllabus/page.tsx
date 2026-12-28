import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { BookOpen } from "lucide-react";
import { RowTile } from "@/components/row-tile";
import { ToConfirm } from "@/components/lesson-book/ui";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireRole } from "@/lib/auth/session";
import { getActor } from "@/lib/lesson-book/actor";
import { canManageSyllabus, LESSON_BOOK_ROLES } from "@/lib/lesson-book/rules";
import { prisma } from "@/lib/prisma";
import { SyllabusImportForm, ValidateButton } from "./syllabus-import";
import { localName } from "@/lib/names";

export default async function SyllabusPage() {
  const profile = await requireRole(...LESSON_BOOK_ROLES);
  const [t, locale, format, actor] = await Promise.all([
    getTranslations("lessonBook"),
    getLocale(),
    getFormatter(),
    getActor(profile),
  ]);
  const { establishmentId } = profile;
  const [subjects, classes, syllabuses] = await Promise.all([
    prisma.subject.findMany({
      where: { establishmentId },
      select: {
        id: true,
        nameFr: true, nameEn: true,
        sectionId: true,
        section: { select: { code: true } },
      },
      orderBy: { nameFr: "asc" },
    }),
    prisma.class.findMany({
      where: { establishmentId, schoolYear: { isCurrent: true } },
      select: { level: true, sectionId: true },
      distinct: ["level", "sectionId"],
      orderBy: { level: "asc" },
    }),
    prisma.syllabus.findMany({
      where: { establishmentId, schoolYear: { isCurrent: true } },
      include: {
        subject: { select: { nameFr: true, nameEn: true } },
        modules: { select: { _count: { select: { lessons: true } } } },
      },
      orderBy: [{ subject: { nameFr: "asc" } }, { level: "asc" }],
    }),
  ]);
  const name = (s: { nameFr: string; nameEn: string }) =>
    localName(s, locale);
  const mine = subjects.filter((s) => canManageSyllabus(actor, s.id));
  const shown = syllabuses.filter((s) => canManageSyllabus(actor, s.subjectId));

  return (
    <>
      <section className="flex flex-col gap-3">
        <h2 className="text-base font-bold">{t("tabs.syllabus")}</h2>
        {shown.length === 0 ? (
          <p className="text-muted-foreground">{t("syllabus.none")}</p>
        ) : (
          <Table className="md:table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="max-md:rounded-e-[0.875rem]">
                  {t("subject")}
                </TableHead>
                <TableHead className="max-md:hidden">
                  {t("syllabus.source")}
                </TableHead>
                <TableHead className="w-80 max-md:hidden">
                  {t("columns.state")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((s) => {
                const source = s.source ?? t("syllabus.noSource");
                const state = (
                  <span className="flex flex-wrap items-center gap-3">
                    {s.validatedAt ? (
                      <span className="text-xs">
                        {t("syllabus.validatedOn", {
                          date: format.dateTime(s.validatedAt, {
                            dateStyle: "medium",
                            timeZone: "Africa/Douala",
                          }),
                        })}
                      </span>
                    ) : (
                      <ToConfirm />
                    )}
                    <ValidateButton id={s.id} validated={!!s.validatedAt} />
                  </span>
                );
                return (
                  <TableRow key={s.id}>
                    <TableCell className="whitespace-normal">
                      <span className="flex items-center gap-3 max-md:items-start">
                        <RowTile tone={s.validatedAt ? "green" : "amber"}>
                          <BookOpen />
                        </RowTile>
                        <span className="min-w-0">
                          <span className="block font-bold">
                            {name(s.subject)} · {s.level}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {t("syllabus.summary", {
                              modules: s.modules.length,
                              lessons: s.modules.reduce(
                                (n, m) => n + m._count.lessons,
                                0
                              ),
                            })}
                            {" · "}
                            {t(`entry.${s.entry}`)}
                          </span>
                          <span className="mt-2 flex flex-col gap-2 md:hidden">
                            <span className="wrap-anywhere">{source}</span>
                            {state}
                          </span>
                        </span>
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-normal wrap-anywhere max-md:hidden">
                      {source}
                    </TableCell>
                    <TableCell className="whitespace-normal max-md:hidden">
                      {state}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </section>
      <SyllabusImportForm
        subjects={mine.map((s) => ({
          id: s.id,
            name: `${name(s)} (${s.section.code})`,
          levels: classes
            .filter((c) => c.sectionId === s.sectionId)
            .map((c) => c.level),
        }))}
      />
    </>
  );
}
