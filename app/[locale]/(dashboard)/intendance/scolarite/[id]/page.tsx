import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { ArrowLeft, Mail, Phone } from "lucide-react";
import { ChildAvatar } from "@/components/child-links";
import { PaymentList } from "@/components/payment-list";
import { PortalEmpty } from "@/components/portal-empty";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import {
  ADMIN_ROLES,
  CASHIER_ROLES,
  FINANCE_ROLES,
  requireFinance,
} from "@/lib/auth/session";
import {
  computeArrears,
  computeStudentBalance,
  getStudentInstallments,
} from "@/lib/fees";
import { getReductions, getStudentPayments } from "@/lib/finance/payments";
import { momoEnabled } from "@/lib/payments/mobilemoney";
import { prisma } from "@/lib/prisma";
import { classSeries } from "@/lib/school-card";
import { studentPhotoUrl } from "@/lib/student-photo";
import { cn } from "@/lib/utils";
import { FeesSummary } from "../../../students/[id]/fees-section";
import { MomoSection } from "../../../students/[id]/momo-section";
import { Panel, PanelEmpty } from "../../../students/[id]/panel";
import { AddPayment } from "./add-payment";
import { AskCancellation } from "../../ask-cancellation";
import { Reductions } from "./reductions";

/** What the bursar knows of a student, and nothing else: who they are, their
 *  class, how to reach the parents, and the money. */
export default async function StudentFeesRecord({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const profile = await requireFinance(...FINANCE_ROLES);
  const { establishmentId } = profile;
  const canCollect = CASHIER_ROLES.includes(profile.role);
  const { id } = await params;
  const [student, year] = await Promise.all([
    prisma.student.findFirst({
      where: { id, establishmentId },
      select: {
        firstName: true,
        lastName: true,
        matricule: true,
        gender: true,
        photo: { select: { updatedAt: true } },
        guardians: {
          select: {
            relationship: true,
            guardian: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                phone: true,
                email: true,
              },
            },
          },
          orderBy: { isPrimary: "desc" },
        },
        enrollments: {
          select: {
            schoolYearId: true,
            status: true,
            class: { select: { name: true } },
          },
        },
      },
    }),
    prisma.schoolYear.findFirst({ where: { establishmentId, isCurrent: true } }),
  ]);
  if (!student) notFound();

  const [t, tFees, tPortal, tPlan, tRecord, tStatus, tCommon, format] =
    await Promise.all([
      getTranslations("intendance"),
      getTranslations("fees"),
      getTranslations("portal.fees"),
      getTranslations("installments"),
      getTranslations("studentRecord"),
      getTranslations("students"),
      getTranslations("common"),
      getFormatter(),
    ]);
  const money = (n: number) => `${format.number(n)}\u00a0FCFA`;
  const name = `${student.lastName} ${student.firstName}`;
  const enrollment = student.enrollments.find((e) => e.schoolYearId === year?.id);
  const series = enrollment && classSeries(enrollment.class.name);

  const header = (
    <section className="rounded-2xl border bg-grad-soft p-5 sm:p-6">
      <Link
        href="/intendance/scolarite"
        className="mb-3 inline-flex min-h-8 items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {tCommon("backToList")}
      </Link>
      <div className="flex items-center gap-4">
        <ChildAvatar
          child={{
            ...student,
            photoUrl: studentPhotoUrl({
              id,
              gender: student.gender,
              photoVersion: student.photo?.updatedAt.getTime() ?? null,
            }),
          }}
          tone={0}
        />
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight wrap-break-word sm:text-3xl">
            {name}
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {tStatus("matricule")} {student.matricule}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge variant="outline" className="bg-card px-3 py-1">
              {enrollment?.class.name ?? tFees("notEnrolled")}
            </Badge>
            {series && (
              <Badge variant="outline" className="bg-card px-3 py-1">
                {tFees("series", { name: series })}
              </Badge>
            )}
            {enrollment && enrollment.status !== "active" && (
              <Badge variant="secondary" className="px-3 py-1">
                {tStatus(`status.${enrollment.status}`)}
              </Badge>
            )}
          </div>
        </div>
      </div>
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

  const [balance, plan, allArrears, payments, reductions, transactions] =
    await Promise.all([
      computeStudentBalance(id, year.id),
      getStudentInstallments(id, year.id),
      computeArrears(establishmentId, year, id),
      getStudentPayments(id),
      getReductions(id, year.id),
      prisma.mobileMoneyTransaction.findMany({
        where: { studentId: id },
        select: {
          id: true,
          amount: true,
          phone: true,
          status: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
    ]);
  const arrears = allArrears.get(id);
  const total = balance.balance + (arrears?.total ?? 0);
  // The oldest debt first: it is the one proposed.
  const years = [
    ...(arrears?.years.filter((y) => y.balance > 0) ?? []),
    ...(enrollment
      ? [{ id: year.id, label: year.label, balance: balance.balance }]
      : []),
  ];
  const lines: [string, number][] = [
    ...balance.schedules.map((s): [string, number] => [s.category, s.amount]),
    ...(balance.reductions > 0
      ? [[tPortal("reductions"), -balance.reductions] satisfies [string, number]]
      : []),
  ];

  return (
    <>
      {header}
      <FeesSummary totalDue={balance.totalDue} totalPaid={balance.totalPaid} />

      {arrears && (
        <Panel title={t("record.arrears")}>
          <dl className="flex flex-col divide-y text-sm">
            {arrears.years.map((y) => (
              <Line key={y.id} label={y.label} value={money(y.balance)} />
            ))}
            <Line
              label={t("record.balanceOf", { year: year.label })}
              value={money(balance.balance)}
            />
            <Line
              label={t(total < 0 ? "record.advance" : "record.total")}
              value={money(Math.abs(total))}
              strong
            />
          </dl>
        </Panel>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel
          title={tPortal("payments")}
          action={
            canCollect &&
            years.length > 0 && (
              <AddPayment studentId={id} studentName={name} years={years} />
            )
          }
        >
          {payments.length === 0 ? (
            <PanelEmpty>{tPortal("noPayments")}</PanelEmpty>
          ) : (
            <PaymentList
              payments={payments}
              yearId={year.id}
              action={(p) =>
                canCollect &&
                !p.reverses &&
                !p.reversedBy &&
                p.cancellations.length === 0 && (
                  <AskCancellation
                    kind="payment"
                    entry={{
                      id: p.id,
                      number: p.receiptNumber,
                      amount: p.amount,
                    }}
                  />
                )
              }
            />
          )}
        </Panel>

        <div className="flex min-w-0 flex-col gap-6">
          <Panel title={tPlan("title")}>
            {plan.rows.length === 0 ? (
              <PanelEmpty>{tPlan("none")}</PanelEmpty>
            ) : (
              <ol className="flex flex-col divide-y">
                {plan.rows.map((row) => (
                  <li
                    key={row.id}
                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold wrap-break-word">
                        {row.label}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {format.dateTime(row.dueDate, {
                          dateStyle: "long",
                          timeZone: "UTC",
                        })}
                      </p>
                    </div>
                    <div className="flex flex-1 items-center justify-end gap-4">
                      <Badge
                        variant={row.overdue ? "destructive" : "secondary"}
                        className={cn(
                          "px-3 py-1",
                          row.covered && "bg-success/10 text-success"
                        )}
                      >
                        {tPlan(
                          row.covered ? "paid" : row.overdue ? "overdue" : "upcoming"
                        )}
                      </Badge>
                      <div className="text-end tabular-nums">
                        <p className="font-bold">{money(row.amount)}</p>
                        {row.remaining > 0 && row.remaining < row.amount && (
                          <p className="text-xs text-muted-foreground">
                            {tPortal("remaining", { amount: money(row.remaining) })}
                          </p>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Panel>

          <Panel title={tPortal("schedules")}>
            {lines.length === 0 ? (
              <PanelEmpty>{tPortal("noSchedules")}</PanelEmpty>
            ) : (
              <dl className="flex flex-col divide-y text-sm">
                {lines.map(([label, value], n) => (
                  <Line key={n} label={label} value={money(value)} />
                ))}
                <Line
                  label={tPortal("totalDue")}
                  value={money(balance.totalDue)}
                  strong
                />
              </dl>
            )}
          </Panel>

          <Reductions
            studentId={id}
            yearId={year.id}
            reductions={reductions}
            canManage={ADMIN_ROLES.includes(profile.role) && !!enrollment}
          />

          {(momoEnabled() || transactions.length > 0) && (
            <MomoSection
              studentId={id}
              schoolYearId={year.id}
              enabled={canCollect && !!enrollment && momoEnabled()}
              transactions={transactions}
            />
          )}

          <Panel title={tRecord("guardians")}>
            {student.guardians.length === 0 ? (
              <PanelEmpty>{tRecord("noGuardians")}</PanelEmpty>
            ) : (
              <ul className="flex flex-col divide-y text-sm">
                {student.guardians.map(({ relationship, guardian: g }) => (
                  <li key={g.id} className="py-3 first:pt-0 last:pb-0">
                    <p className="font-semibold">
                      {g.lastName} {g.firstName}{" "}
                      <span className="font-normal text-muted-foreground">
                        ({relationship})
                      </span>
                    </p>
                    <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1">
                      {g.phone && (
                        <Contact icon={Phone} href={`tel:${g.phone}`} text={g.phone} />
                      )}
                      {g.email && (
                        <Contact icon={Mail} href={`mailto:${g.email}`} text={g.email} />
                      )}
                      {!g.phone && !g.email && (
                        <span className="text-muted-foreground">
                          {tRecord("noContact")}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}

function Line({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-4 py-3 first:pt-0 last:pb-0",
        strong && "font-bold"
      )}
    >
      <dt className="min-w-0 wrap-break-word">{label}</dt>
      <dd className="shrink-0 font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function Contact({
  icon: Icon,
  href,
  text,
}: {
  icon: typeof Phone;
  href: string;
  text: string;
}) {
  return (
    <a
      href={href}
      className="inline-flex min-h-8 items-center gap-1.5 wrap-anywhere text-brand-ink hover:underline"
    >
      <Icon aria-hidden className="size-3.5 shrink-0" />
      <bdi dir="ltr">{text}</bdi>
    </a>
  );
}
