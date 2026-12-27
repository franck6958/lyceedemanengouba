import { getTranslations } from "next-intl/server";
import { PortalEmpty } from "@/components/portal-empty";
import { FINANCE_ROLES, requireFinance } from "@/lib/auth/session";
import { getStudentRows } from "@/lib/finance/students";
import { prisma } from "@/lib/prisma";
import { StudentBalances } from "../../fees/student-balances";

/** Every student: what is due, paid and left. */
export default async function StudentFeesPage() {
  const { establishmentId } = await requireFinance(...FINANCE_ROLES);
  const [t, year] = await Promise.all([
    getTranslations("intendance"),
    prisma.schoolYear.findFirst({ where: { establishmentId, isCurrent: true } }),
  ]);
  const header = (
    <section className="rounded-2xl border bg-grad-soft p-6">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
        {t("pages.students")}
      </h1>
      {year && (
        <p className="mt-1 text-sm text-muted-foreground">
          {t("year", { year: year.label })}
        </p>
      )}
    </section>
  );
  if (!year) {
    return (
      <>
        {header}
        <PortalEmpty message={t("noYear")} />
      </>
    );
  }
  const [rows, classes] = await Promise.all([
    getStudentRows(establishmentId, year),
    prisma.class.findMany({
      where: { schoolYearId: year.id },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);
  return (
    <>
      {header}
      <StudentBalances rows={rows} classes={classes} inFinance />
    </>
  );
}
