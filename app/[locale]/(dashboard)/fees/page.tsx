import { getTranslations } from "next-intl/server";
import { FeeFigures } from "@/components/fee-figures";
import { PortalEmpty } from "@/components/portal-empty";
import { prisma } from "@/lib/prisma";
import { requireRole, ADMIN_ROLES } from "@/lib/auth/session";
import { feeTotals, getStudentRows } from "@/lib/finance/students";
import { getSeries } from "@/lib/school-card";
import { AutoReminders } from "./auto-reminders";
import { FeeScheduleManager } from "./fee-schedule-manager";
import { FeesTabs } from "./fees-tabs";
import { StudentBalances } from "./student-balances";

export default async function FeesPage() {
  const profile = await requireRole(...ADMIN_ROLES);
  const { establishmentId } = profile;
  const [t, currentYear] = await Promise.all([
    getTranslations("fees"),
    prisma.schoolYear.findFirst({
      where: { establishmentId, isCurrent: true },
    }),
  ]);

  const header = (
    <section className="rounded-2xl border bg-grad-soft p-6">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
        {t("title")}
      </h1>
      {currentYear && (
        <p className="mt-1 text-sm text-muted-foreground">
          {t("year", { year: currentYear.label })}
        </p>
      )}
    </section>
  );

  if (!currentYear) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <PortalEmpty message={t("noYear")} />
      </div>
    );
  }

  const [classes, schedules, rows, settings] = await Promise.all([
    prisma.class.findMany({
      where: { schoolYearId: currentYear.id },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.feeSchedule.findMany({
      where: { schoolYearId: currentYear.id },
      select: { id: true, classId: true, category: true, amount: true },
      orderBy: { category: "asc" },
    }),
    getStudentRows(establishmentId, currentYear),
    prisma.establishment.findUniqueOrThrow({
      where: { id: establishmentId },
      select: {
        feeReminderEvery: true,
        feeReminderBefore: true,
        feeReminderRunOn: true,
        feeReminderCount: true,
      },
    }),
  ]);

  const balanceList = <StudentBalances rows={rows} classes={classes} />;

  return (
    <div className="flex flex-col gap-6">
      {header}

      <FeeFigures totals={feeTotals(rows)} />

      <AutoReminders
        every={settings.feeReminderEvery}
        before={settings.feeReminderBefore}
        lastRun={settings.feeReminderRunOn}
        lastCount={settings.feeReminderCount}
        canEdit
      />

      <FeesTabs
        students={balanceList}
        schedules={
          <FeeScheduleManager
            schedules={schedules}
            classes={classes}
            series={getSeries(classes)}
            schoolYearId={currentYear.id}
          />
        }
      />
    </div>
  );
}
