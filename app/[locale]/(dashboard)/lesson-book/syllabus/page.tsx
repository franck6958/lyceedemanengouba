import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { Panel, ToConfirm } from "@/components/lesson-book/ui";
import { requireRole } from "@/lib/auth/session";
import { getActor } from "@/lib/lesson-book/actor";
import { canManageSyllabus, LESSON_BOOK_ROLES } from "@/lib/lesson-book/rules";
import { prisma } from "@/lib/prisma";
import { SyllabusImportForm, ValidateButton } from "./syllabus-import";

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
    locale === "en" ? s.nameEn : s.nameFr;
  const mine = subjects.filter((s) => canManageSyllabus(actor, s.id));
  const shown = syllabuses.filter((s) => canManageSyllabus(actor, s.subjectId));

  return (
    <>
      <Panel title={t("tabs.syllabus")}>
        {shown.length === 0 ? (
          <p>{t("syllabus.none")}</p>
        ) : (
          <ul className="divide-y">
            {shown.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="font-bold">
                    {name(s.subject)} · {s.level}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {t("syllabus.summary", {
                      modules: s.modules.length,
                      lessons: s.modules.reduce((n, m) => n + m._count.lessons, 0),
                    })}
                    {" · "}
                    {t(`entry.${s.entry}`)}
                  </p>
                  <p className="text-sm break-words">
                    {t("syllabus.source")} : {s.source ?? t("syllabus.noSource")}
                  </p>
                </div>
                {s.validatedAt ? (
                  <span className="text-sm">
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
              </li>
            ))}
          </ul>
        )}
      </Panel>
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
