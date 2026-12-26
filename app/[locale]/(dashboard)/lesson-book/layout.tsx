import { getTranslations } from "next-intl/server";
import { BookTabs, type Tab } from "@/components/lesson-book/tabs";
import { requireRole } from "@/lib/auth/session";
import { getActor } from "@/lib/lesson-book/actor";
import { LESSON_BOOK_ROLES } from "@/lib/lesson-book/rules";
import { prisma } from "@/lib/prisma";

export default async function LessonBookLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await requireRole(...LESSON_BOOK_ROLES);
  const [t, actor, corrections] = await Promise.all([
    getTranslations("lessonBook"),
    getActor(profile),
    profile.role === "censeur"
      ? prisma.lessonCorrection.count({
          where: {
            status: "pending",
            note: { establishmentId: profile.establishmentId },
          },
        })
      : 0,
  ]);
  const common: Tab[] = ["week", "progress", "overdue"];
  const tabs: Tab[] =
    actor.role === "enseignant"
      ? ["day", ...common, ...(actor.leads.length ? ["syllabus" as const] : [])]
      : actor.role === "censeur"
        ? ["visas", ...common, "syllabus"]
        : actor.role === "inspecteur"
          ? ["teachers", ...common]
          : [...common, "syllabus", "settings"];
  return (
    <div className="flex flex-col gap-6 text-sm">
      <section className="rounded-2xl border bg-grad-soft p-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {t("title")}
        </h1>
        <p className="mt-1 text-muted-foreground">{t("subtitle")}</p>
      </section>
      <BookTabs
        tabs={tabs.map((key) => ({
          key,
          count: key === "visas" ? corrections : undefined,
        }))}
      />
      {children}
    </div>
  );
}
