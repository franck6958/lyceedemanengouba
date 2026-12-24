import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { resolvePortalContext } from "@/lib/portal";
import { computeStudentBalance, getStudentInstallments } from "@/lib/fees";
import { PortalHeader } from "@/components/portal-header";
import { PortalEmpty } from "@/components/portal-empty";
import { FeesView } from "./fees-view";

export default async function MyFeesPage({
  searchParams,
}: {
  searchParams: Promise<{ child?: string }>;
}) {
  const profile = await requireRole("eleve", "parent");
  const { child } = await searchParams;
  const t = await getTranslations("portal");
  const { students, active } = await resolvePortalContext(profile, child);

  if (!active) return <PortalEmpty message={t("noChildren")} />;

  const header = (
    <PortalHeader title={t("fees.title")} students={students} active={active} />
  );

  const currentYear = await prisma.schoolYear.findFirst({
    where: { establishmentId: profile.establishmentId, isCurrent: true },
  });

  if (!currentYear) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <PortalEmpty message={t("noYear")} />
      </div>
    );
  }

  const [balance, installments] = await Promise.all([
    computeStudentBalance(active.id, currentYear.id),
    getStudentInstallments(active.id, currentYear.id),
  ]);

  return (
    <div className="flex flex-col gap-6">
      {header}
      <FeesView {...balance} installments={installments} />
    </div>
  );
}
