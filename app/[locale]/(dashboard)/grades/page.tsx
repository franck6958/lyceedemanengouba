import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { requireRole, ADMIN_ROLES } from "@/lib/auth/session";
import { ClassReportCards } from "@/components/class-report-cards";
import { TermsManager } from "./terms-manager";
import { GradeEntryPicker } from "./grade-entry-picker";

export default async function GradesPage() {
  const profile = await requireRole("super_admin", "direction", "enseignant");

  const t = await getTranslations("terms");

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

  let pairs: { class: { id: string; name: string; sectionId: string }; subject: { id: string; nameFr: string } }[] = [];

  if (profile.role === "enseignant") {
    const assignments = await prisma.staffAssignment.findMany({
      where: { staffId: profile.staffId ?? "" },
      include: { class: true, subject: true },
    });
    pairs = assignments.map((a) => ({ class: a.class, subject: a.subject }));
  } else if (currentYear) {
    const classes = await prisma.class.findMany({
      where: { schoolYearId: currentYear.id },
      include: { classSubjects: { include: { subject: true } } },
    });
    pairs = classes.flatMap((c) =>
      c.classSubjects.map((cs) => ({
        class: { id: c.id, name: c.name, sectionId: c.sectionId },
        subject: cs.subject,
      }))
    );
  }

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
                        .map(({ id, name, order, sequences }) => ({
                          id,
                          name,
                          order,
                          sequences: sequences.map((seq) => ({
                            id: seq.id,
                            name: seq.name,
                            order: seq.order,
                          })),
                        })),
                    }))
                )}
                schoolYearId={currentYear.id}
              />
            ) : (
              <p className="text-sm text-muted-foreground">{t("noYear")}</p>
            )}
          </CardContent>
        </Card>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Saisie des notes</CardTitle>
        </CardHeader>
        <CardContent>
          <GradeEntryPicker pairs={pairs} terms={terms} />
        </CardContent>
      </Card>
    </div>
  );
}
