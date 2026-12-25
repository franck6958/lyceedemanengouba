import { getFormatter, getTranslations } from "next-intl/server";
import {
  CircleCheck,
  Clock,
  HandCoins,
  type LucideIcon,
  Wallet,
} from "lucide-react";
import { PortalEmpty } from "@/components/portal-empty";
import { chipTone } from "@/lib/chip-tone";
import { cn } from "@/lib/utils";
import { prisma } from "@/lib/prisma";
import { requireRole, ADMIN_ROLES } from "@/lib/auth/session";
import { computeOverdueAmounts, computeStudentBalances } from "@/lib/fees";
import { AutoReminders } from "./auto-reminders";
import { FeeScheduleManager } from "./fee-schedule-manager";
import { FeesTabs } from "./fees-tabs";
import { StudentBalances } from "./student-balances";

export default async function FeesPage() {
  const profile = await requireRole("super_admin", "direction", "secretariat");
  const { establishmentId } = profile;
  const [t, format, currentYear] = await Promise.all([
    getTranslations("fees"),
    getFormatter(),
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

  const [classes, schedules, students] = await Promise.all([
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
    prisma.student.findMany({
      where: { establishmentId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        enrollments: {
          where: { schoolYearId: currentYear.id },
          select: { class: { select: { id: true, name: true } } },
          take: 1,
        },
      },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    }),
  ]);

  const [balances, overdue, settings] = await Promise.all([
    computeStudentBalances(
      students.map((s) => s.id),
      currentYear.id
    ),
    computeOverdueAmounts(currentYear.id),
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
  const rows = students.map((s) => ({
    id: s.id,
    name: `${s.lastName} ${s.firstName}`,
    class: s.enrollments[0]?.class ?? null,
    overdue: overdue.get(s.id) ?? 0,
    ...balances.get(s.id)!,
  }));

  // Former students are listed but are not expected to pay this year.
  const enrolled = rows.filter((r) => r.class);
  const sum = (amounts: number[]) => amounts.reduce((a, b) => a + b, 0);
  const due = sum(enrolled.map((r) => r.totalDue));
  const paid = sum(enrolled.map((r) => r.totalPaid));
  const left = sum(enrolled.map((r) => Math.max(0, r.balance)));
  const late = enrolled.filter((r) => r.overdue > 0);
  const settled = enrolled.filter((r) => r.totalDue > 0 && r.balance <= 0);
  const money = (n: number) => `${format.number(n)}\u00a0FCFA`;

  const balanceList = <StudentBalances rows={rows} classes={classes} />;

  return (
    <div className="flex flex-col gap-6">
      {header}

      <section className="@container">
        <div className="grid gap-3 @xl:grid-cols-2 @6xl:grid-cols-4">
          <Figure
            icon={HandCoins}
            tone={chipTone(1)}
            label={t("collected")}
            value={money(paid)}
            detail={t("ofDue", { amount: money(due) })}
          />
          <Figure
            icon={Wallet}
            tone={chipTone(0)}
            label={t("left")}
            value={money(left)}
            detail={t("collectedShare", {
              percent: due > 0 ? Math.min(100, Math.floor((paid / due) * 100)) : 0,
            })}
          />
          <Figure
            icon={Clock}
            tone={
              late.length > 0
                ? "bg-destructive/10 text-destructive"
                : chipTone(1)
            }
            label={t("overdue")}
            value={money(sum(late.map((r) => r.overdue)))}
            detail={t("studentCount", { count: late.length })}
          />
          <Figure
            icon={CircleCheck}
            tone={chipTone(2)}
            label={t("settledStudents")}
            value={`${format.number(settled.length)} / ${format.number(enrolled.length)}`}
            detail={t("settledHint")}
          />
        </div>
      </section>

      <AutoReminders
        every={settings.feeReminderEvery}
        before={settings.feeReminderBefore}
        lastRun={settings.feeReminderRunOn}
        lastCount={settings.feeReminderCount}
        canEdit={ADMIN_ROLES.includes(profile.role)}
      />

      {ADMIN_ROLES.includes(profile.role) ? (
        <FeesTabs
          students={balanceList}
          schedules={
            <FeeScheduleManager
              schedules={schedules}
              classes={classes}
              schoolYearId={currentYear.id}
            />
          }
        />
      ) : (
        balanceList
      )}
    </div>
  );
}

function Figure({
  icon: Icon,
  tone,
  label,
  value,
  detail,
}: {
  icon: LucideIcon;
  tone: string;
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-4 rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
      <span
        aria-hidden
        className={cn(
          "grid size-11 shrink-0 place-items-center rounded-2xl",
          tone
        )}
      >
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="text-lg font-bold tracking-tight tabular-nums">{value}</p>
        <p className="text-xs text-muted-foreground">{detail}</p>
      </div>
    </div>
  );
}
