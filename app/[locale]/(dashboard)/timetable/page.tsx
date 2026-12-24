import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { requireRole, INTERNAL_ROLES } from "@/lib/auth/session";
import { type ClassGroup, TimetableBrowser } from "./timetable-browser";

export default async function TimetablePage() {
  const profile = await requireRole(...INTERNAL_ROLES);
  const { establishmentId } = profile;

  const [t, tSections, classes, staff] = await Promise.all([
    getTranslations("timetable"),
    getTranslations("sections"),
    prisma.class.findMany({
      where: { schoolYear: { establishmentId, isCurrent: true } },
      select: {
        id: true,
        name: true,
        section: { select: { code: true } },
        _count: { select: { lessons: true } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.staff.findMany({
      where: { establishmentId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        _count: {
          select: {
            lessons: { where: { class: { schoolYear: { isCurrent: true } } } },
          },
        },
      },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    }),
  ]);

  const groups: ClassGroup[] = (["FR", "EN"] as const)
    .map((code) => ({
      label: tSections(code),
      classes: classes
        .filter((c) => c.section.code === code)
        .map((c) => ({ id: c.id, name: c.name, lessons: c._count.lessons })),
    }))
    .filter((group) => group.classes.length > 0);

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-2xl border bg-grad-soft p-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {t("title")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
      </section>
      <TimetableBrowser
        groups={groups}
        teachers={staff.map((s) => ({
          id: s.id,
          name: `${s.lastName} ${s.firstName}`,
          lessons: s._count.lessons,
        }))}
      />
    </div>
  );
}
