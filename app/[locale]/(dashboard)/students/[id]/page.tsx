import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { FileText } from "lucide-react";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { prisma } from "@/lib/prisma";
import {
  requireRole,
  COUNCIL_ROLES,
  REGISTRAR_ROLES,
} from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { EnrollmentHistory } from "./enrollment-history";
import { GuardiansManager } from "./guardians-manager";
import { isYearDecision } from "@/lib/report-card-fields";
import { ReportCardSection, type TermRecord } from "./report-card-section";
import { DisciplineSection } from "./discipline-section";
import { FeesSection } from "./fees-section";
import { InstallmentsSection } from "./installments-section";
import { MomoSection } from "./momo-section";
import { computeStudentBalance, getStudentInstallments } from "@/lib/fees";
import { momoEnabled } from "@/lib/payments/mobilemoney";

export default async function StudentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const profile = await requireRole(
    "super_admin",
    "direction",
    "censeur",
    "secretariat",
    "enseignant"
  );
  const t = await getTranslations("students");
  const tx = await getTranslations("exports");

  const student = await prisma.student.findFirst({
    where: { id, establishmentId: profile.establishmentId },
  });

  if (!student) notFound();

  const [enrollments, guardians] = await Promise.all([
    prisma.enrollment.findMany({
      where: { studentId: id },
      include: { class: true, schoolYear: true },
      orderBy: { enrolledAt: "desc" },
    }),
    prisma.studentGuardian.findMany({
      where: { studentId: id },
      include: { guardian: true },
    }),
  ]);

  const canManage = REGISTRAR_ROLES.includes(profile.role);

  const currentSchoolYear = await prisma.schoolYear.findFirst({
    where: { establishmentId: profile.establishmentId, isCurrent: true },
  });
  const balance = canManage && currentSchoolYear
    ? await computeStudentBalance(id, currentSchoolYear.id)
    : null;
  const installmentsData = canManage && currentSchoolYear
    ? await getStudentInstallments(id, currentSchoolYear.id)
    : null;
  const momoTransactions = canManage && currentSchoolYear
    ? await prisma.mobileMoneyTransaction.findMany({
        where: { studentId: id },
        orderBy: { createdAt: "desc" },
        take: 5,
      })
    : [];
  const tInst = await getTranslations("installments");
  const tMomo = await getTranslations("momo");

  const currentEnrollment = enrollments[0];
  const terms = currentEnrollment
    ? await prisma.term.findMany({
        where: {
          schoolYearId: currentEnrollment.schoolYearId,
          sectionId: currentEnrollment.class.sectionId,
        },
        orderBy: { order: "asc" },
      })
    : [];

  const remarks = await prisma.reportCardRemark.findMany({
    where: { studentId: id, termId: { in: terms.map((t) => t.id) } },
  });
  const hours = (value: { toString(): string } | null) =>
    value === null ? null : Number(value);
  const recordsByTerm: Record<string, TermRecord> = Object.fromEntries(
    remarks.map((r) => [
      r.termId,
      {
        remark: r.remark,
        decision: isYearDecision(r.decision) ? r.decision : null,
        council: {
          workBlame: r.workBlame,
          conductWarning: r.conductWarning,
          conductBlame: r.conductBlame,
          honourRoll: r.honourRoll,
          encouragements: r.encouragements,
          congratulations: r.congratulations,
        },
        conduct: {
          absenceHours: hours(r.absenceHours),
          unjustifiedHours: hours(r.unjustifiedHours),
          detentionHours: hours(r.detentionHours),
          exclusionDays: hours(r.exclusionDays),
        },
      },
    ])
  );
  const canManageCouncil = COUNCIL_ROLES.includes(profile.role);

  const [absences, sanctions] = await Promise.all([
    prisma.absence.findMany({
      where: { studentId: id },
      orderBy: { date: "desc" },
    }),
    prisma.sanction.findMany({
      where: { studentId: id },
      orderBy: { date: "desc" },
    }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>
                {student.lastName} {student.firstName}
              </CardTitle>
              <CardDescription>
                {t("matricule")}: {student.matricule}
                {student.dob ? ` · ${t("dob")}: ${formatDate(student.dob)}` : ""}
                {student.pob ? ` · ${t("pob")}: ${student.pob}` : ""}
              </CardDescription>
            </div>
            {canManage && (
              <a
                href={`/students/${id}/certificate`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-primary/65 bg-card px-4 py-1.5 text-sm font-semibold text-brand-ink transition-colors hover:bg-brand-soft dark:bg-transparent"
              >
                <FileText className="size-4" />
                {tx("certificate")}
              </a>
            )}
          </div>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">{t("class")}</CardTitle>
        </CardHeader>
        <div className="px-6 pb-6">
          <EnrollmentHistory enrollments={enrollments} canManage={canManage} />
        </div>
      </Card>

      <Card>
        <CardHeader>
          <GuardiansManager
            studentId={id}
            guardians={guardians}
            canManage={canManage}
          />
        </CardHeader>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Bulletin</CardTitle>
        </CardHeader>
        <div className="px-6 pb-6">
          <ReportCardSection
            studentId={id}
            terms={terms}
            recordsByTerm={recordsByTerm}
            canManageRemark={canManageCouncil || profile.role === "enseignant"}
            canManageCouncil={canManageCouncil}
          />
        </div>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Vie scolaire</CardTitle>
        </CardHeader>
        <div className="px-6 pb-6">
          <DisciplineSection
            studentId={id}
            absences={absences}
            sanctions={sanctions}
            canManage={["super_admin", "direction", "censeur"].includes(
              profile.role
            )}
          />
        </div>
      </Card>

      {canManage && balance && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Scolarité & Paiements</CardTitle>
          </CardHeader>
          <div className="px-6 pb-6">
            <FeesSection
              studentId={id}
              schoolYearId={currentSchoolYear?.id ?? null}
              totalDue={balance.totalDue}
              totalPaid={balance.totalPaid}
              balance={balance.balance}
              payments={balance.payments}
              canManage={canManage}
            />
          </div>
        </Card>
      )}

      {canManage && currentSchoolYear && installmentsData && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{tInst("title")}</CardTitle>
          </CardHeader>
          <div className="px-6 pb-6">
            <InstallmentsSection
              studentId={id}
              schoolYearId={currentSchoolYear.id}
              installments={installmentsData.rows.map((r) => ({
                id: r.id,
                label: r.label,
                amount: r.amount,
                dueDate: formatDate(r.dueDate),
                covered: r.covered,
                overdue: r.overdue,
              }))}
              overdueAmount={installmentsData.overdueAmount}
              canManage={canManage}
            />
          </div>
        </Card>
      )}

      {canManage && currentSchoolYear && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{tMomo("title")}</CardTitle>
          </CardHeader>
          <div className="px-6 pb-6">
            <MomoSection
              studentId={id}
              schoolYearId={currentSchoolYear.id}
              enabled={momoEnabled()}
              transactions={momoTransactions.map((tx) => ({
                id: tx.id,
                amount: tx.amount,
                phone: tx.phone,
                status: tx.status,
                createdAt: formatDate(tx.createdAt),
              }))}
            />
          </div>
        </Card>
      )}
    </div>
  );
}
