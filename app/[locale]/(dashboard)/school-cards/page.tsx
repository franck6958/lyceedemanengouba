import { getTranslations } from "next-intl/server";
import { PortalEmpty } from "@/components/portal-empty";
import { SchoolCard } from "@/components/school-card";
import { REGISTRAR_ROLES, requireSession } from "@/lib/auth/session";
import { getPortalStudents } from "@/lib/portal";
import {
  canDownloadCards,
  getCardClasses,
  getClassCards,
  getStudentCards,
} from "@/lib/school-cards";
import { CardsBrowser } from "./cards-browser";

export default async function SchoolCardsPage({
  searchParams,
}: {
  searchParams: Promise<{ class?: string | string[] }>;
}) {
  const profile = await requireSession();
  const t = await getTranslations("schoolCards");

  if (profile.role === "eleve" || profile.role === "parent") {
    const students = await getPortalStudents(profile);
    const cards = await getStudentCards(students.map((s) => s.id));
    const own = profile.role === "eleve";
    return (
      <div className="flex flex-col gap-6">
        <Title
          title={t("title")}
          subtitle={t(own ? "ownSubtitle" : "childrenSubtitle")}
        />
        {cards.length === 0 && (
          <PortalEmpty message={t(own ? "noOwnCard" : "noChildCard")} />
        )}
        <ul className="grid gap-6 xl:grid-cols-2">
          {cards.map((card) => (
            <li key={card.studentId} className="w-full max-w-2xl">
              <SchoolCard card={card} />
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const [{ class: asked }, classes] = await Promise.all([
    searchParams,
    getCardClasses(profile),
  ]);
  // Only among the classes the user may see.
  const klass = classes.find((c) => c.id === asked) ?? classes[0];

  return (
    <div className="flex flex-col gap-6">
      <Title title={t("title")} subtitle={t("subtitle")} />
      {klass ? (
        <CardsBrowser
          key={klass.id}
          classes={classes.map((c) => ({
            id: c.id,
            name: c.name,
            section: c.section.code,
          }))}
          classId={klass.id}
          cards={await getClassCards(klass.id)}
          canDownload={canDownloadCards(profile, klass)}
          canComplete={REGISTRAR_ROLES.includes(profile.role)}
        />
      ) : (
        <PortalEmpty
          message={t(
            profile.role === "enseignant" ? "notMainTeacher" : "noClass"
          )}
        />
      )}
    </div>
  );
}

function Title({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <section className="rounded-2xl border bg-grad-soft p-6">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
    </section>
  );
}
