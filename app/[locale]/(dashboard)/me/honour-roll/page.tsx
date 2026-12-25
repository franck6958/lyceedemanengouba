import { getTranslations } from "next-intl/server";
import { HonourCertificateCard } from "@/components/honour-certificate-card";
import { PortalEmpty } from "@/components/portal-empty";
import { PortalHeader } from "@/components/portal-header";
import { requireRole } from "@/lib/auth/session";
import { getStudentHonours, toCertificate } from "@/lib/honour-certificates";
import { resolvePortalContext } from "@/lib/portal";

/** The rolls of honour of the pupil, or of one of the parent's children. */
export default async function MyHonourRollPage({
  searchParams,
}: {
  searchParams: Promise<{ child?: string }>;
}) {
  const profile = await requireRole("eleve", "parent");
  const { child } = await searchParams;
  const [t, tPortal, { students, active }] = await Promise.all([
    getTranslations("honourCertificates"),
    getTranslations("portal"),
    resolvePortalContext(profile, child),
  ]);
  if (!active) return <PortalEmpty message={tPortal("noChildren")} />;
  const honours = await getStudentHonours(active.id);

  return (
    <div className="flex flex-col gap-6">
      <PortalHeader title={t("title")} students={students} active={active} />
      {honours.length === 0 ? (
        <PortalEmpty message={t("none")} />
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          {honours.map((row) => (
            <HonourCertificateCard
              key={row.id}
              certificate={toCertificate(row)}
              pdfHref={`/students/${row.studentId}/honour-certificate?termId=${row.termId}`}
              pdfLabel={t("download")}
            />
          ))}
        </div>
      )}
    </div>
  );
}
