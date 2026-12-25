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
          ? common
          : [...common, "syllabus", "settings"];
  return (
    <div className="lesson-book flex flex-col gap-5">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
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
