import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, FileText } from "lucide-react";
import { StudentPhoto } from "@/components/child-links";
import { PortalEmpty } from "@/components/portal-empty";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import {
  requireRole,
  ADMIN_ROLES,
  COUNCIL_ROLES,
  REGISTRAR_ROLES,
} from "@/lib/auth/session";
import { computeStudentBalance, getStudentInstallments } from "@/lib/fees";
import { getReductions, getStudentPayments } from "@/lib/finance/payments";
import { momoEnabled } from "@/lib/payments/mobilemoney";
import { getLateTotals } from "@/lib/lateness";
import { prisma } from "@/lib/prisma";
import { toRemarkResults } from "@/lib/council-remark";
import { computeStudentTermAverages } from "@/lib/grades";
import { isYearDecision } from "@/lib/report-card-fields";
import { canViewClassCards } from "@/lib/school-cards";
import { canEditRecord } from "@/lib/student-access";
import { studentPhotoUrl } from "@/lib/student-photo";
import { cn } from "@/lib/utils";
import { Reductions } from "../../intendance/scolarite/[id]/reductions";
import { DisciplineSection } from "./discipline-section";
import { EditDetailsButton } from "./edit-details-button";
import { EditStudentButton } from "./edit-student-button";
import { EnrollmentHistory } from "./enrollment-history";
import { FeesSummary, PaymentsSection } from "./fees-section";
import { GuardiansManager } from "./guardians-manager";
import { InstallmentsSection } from "./installments-section";
import { MomoSection } from "./momo-section";
import { Panel } from "./panel";
import { RecordTabs, RecordTile } from "./record-tabs";
import { ReportCardSection, type TermRecord } from "./report-card-section";
import { localName } from "@/lib/names";

/** What the student owes and has paid; only for those who handle payments. */
async function getFees(
  studentId: string,
  year: { id: string; startDate: Date }
) {
  const [balance, reductions, payments, installments, transactions] = await Promise.all([
    computeStudentBalance(studentId, year.id),
    getReductions(studentId, year.id),
    getStudentPayments(studentId, year),
    getStudentInstallments(studentId, year.id),
    prisma.mobileMoneyTransaction.findMany({
      where: { studentId },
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
  return { ...balance, granted: reductions, payments, installments, transactions };
}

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
  const { establishmentId } = profile;
  const canManage = REGISTRAR_ROLES.includes(profile.role);
  const canSeeFees = ADMIN_ROLES.includes(profile.role);
  const canManageCouncil = COUNCIL_ROLES.includes(profile.role);

  const [student, currentYear] = await Promise.all([
    prisma.student.findFirst({
      where: { id, establishmentId },
      include: { photo: { select: { updatedAt: true } } },
    }),
    prisma.schoolYear.findFirst({
      where: { establishmentId, isCurrent: true },
      select: { id: true, startDate: true },
    }),
  ]);
  if (!student) notFound();

  const [
    t,
    tRecord,
    tCommon,
    tExports,
    tFees,
    tPortal,
    tSections,
    format,
    enrollments,
    guardians,
    absences,
    sanctions,
    fees,
    classes,
    lates,
    missed,
    locale,
  ] = await Promise.all([
    getTranslations("students"),
    getTranslations("studentRecord"),
    getTranslations("common"),
    getTranslations("exports"),
    getTranslations("fees"),
    getTranslations("portal"),
    getTranslations("sections"),
    getFormatter(),
    prisma.enrollment.findMany({
      where: { studentId: id },
      include: {
        class: { include: { section: { select: { code: true } } } },
        schoolYear: { select: { label: true } },
      },
      orderBy: { enrolledAt: "desc" },
    }),
    prisma.studentGuardian.findMany({
      where: { studentId: id },
      include: { guardian: true },
      orderBy: { isPrimary: "desc" },
    }),
    prisma.absence.findMany({
      where: { studentId: id },
      select: { id: true, date: true, justified: true, justification: true },
      orderBy: { date: "desc" },
    }),
    prisma.sanction.findMany({
      where: { studentId: id },
      select: { id: true, type: true, reason: true, date: true },
      orderBy: { date: "desc" },
    }),
    canSeeFees && currentYear ? getFees(id, currentYear) : null,
    canManage && currentYear
      ? prisma.class.findMany({
          where: { schoolYearId: currentYear.id },
          select: { id: true, name: true, section: { select: { code: true } } },
          orderBy: { name: "asc" },
        })
      : [],
    getLateTotals(id),
    prisma.lessonAttendance.findMany({
      where: {
        studentId: id,
        present: false,
        rollCall: { class: { schoolYear: { isCurrent: true } } },
      },
      select: {
        justified: true,
        rollCall: {
          select: {
            id: true,
            date: true,
            startTime: true,
            endTime: true,
            subject: { select: { nameFr: true, nameEn: true } },
          },
        },
      },
      orderBy: [
        { rollCall: { date: "desc" } },
        { rollCall: { startTime: "desc" } },
      ],
    }),
    getLocale(),
  ]);

  const latest = enrollments[0];
  const terms = latest
    ? await prisma.term.findMany({
        where: {
          schoolYearId: latest.schoolYearId,
          sectionId: latest.class.sectionId,
        },
        select: { id: true, name: true },
        orderBy: { order: "asc" },
      })
    : [];
  const termIds = terms.map((term) => term.id);
  const [remarks, termAverages] = await Promise.all([
    prisma.reportCardRemark.findMany({
      where: { studentId: id, termId: { in: termIds } },
    }),
    latest ? computeStudentTermAverages(id, latest.classId, termIds) : null,
  ]);
  // Remarks are written in the language the report card is printed in.
  const remarkLang = latest?.class.section.code === "EN" ? "en" : "fr";
  const resultsByTerm = Object.fromEntries(
    [...(termAverages ?? [])].map(([termId, { average, subjects }]) => [
      termId,
      toRemarkResults(average, subjects, remarkLang),
    ])
  );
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

  const thisYear = enrollments.find((e) => e.schoolYearId === currentYear?.id);
  const photoVersion = student.photo?.updatedAt.getTime() ?? null;
  const klass = thisYear?.class ?? { mainTeacherId: null };
  const canEdit = canEditRecord(profile, klass);
  const photoUrl =
    photoVersion === null || canViewClassCards(profile, klass)
      ? studentPhotoUrl({ id, gender: student.gender, photoVersion })
      : null;
  // Whole days are listed as absences already.
  const absentDays = new Set(absences.map((a) => a.date.getTime()));
  const missedLessons = missed
    .filter((l) => !absentDays.has(l.rollCall.date.getTime()))
    .slice(0, 20)
    .map(({ justified, rollCall: { id, date, startTime, endTime, subject } }) => ({
      id,
      date,
      hours: `${startTime} – ${endTime}`,
      subject: subject && localName(subject, locale),
      justified,
    }));
  const unjustified = absences.filter((a) => !a.justified).length;
  const money = (n: number) => `${format.number(n)}\u00a0FCFA`;
  const details = [
    {
      label: t("dob"),
      value:
        student.dob &&
        // Calendar dates are stored at midnight UTC.
        format.dateTime(student.dob, { dateStyle: "long", timeZone: "UTC" }),
    },
    { label: t("pob"), value: student.pob },
    {
      label: t("gender"),
      value:
        student.gender === "F"
          ? t("genderF")
          : student.gender === "M"
            ? t("genderM")
            : null,
    },
    {
      label: t("section"),
      value: thisYear && tSections(thisYear.class.section.code),
    },
    { label: t("fatherName"), value: student.fatherName },
    { label: t("motherName"), value: student.motherName },
    ...(student.address
      ? [{ label: tRecord("address"), value: student.address }]
      : []),
  ];

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-2xl border bg-grad-soft p-5 sm:p-6">
        <Link
          href={thisYear ? `/students?class=${thisYear.classId}` : "/students"}
          className="mb-3 inline-flex min-h-8 items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft aria-hidden className="size-4" />
          {tCommon("backToList")}
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-5">
          <div className="flex min-w-0 items-center gap-4 sm:gap-5">
            {photoUrl ? (
              <StudentPhoto
                src={photoUrl}
                className="size-16 rounded-2xl sm:size-20"
              />
            ) : (
              <span
                aria-hidden
                className="grid size-16 shrink-0 place-items-center rounded-2xl bg-grad-nav text-xl font-bold text-white sm:size-20 sm:text-2xl dark:text-[#140f22]"
              >
                {`${student.lastName.charAt(0)}${student.firstName.charAt(0)}`.toUpperCase()}
              </span>
            )}
            <div className="min-w-0">
              <h1 className="text-xl font-bold tracking-tight wrap-break-word sm:text-3xl">
                {student.lastName} {student.firstName}
              </h1>
              <p className="mt-0.5 text-sm break-words text-muted-foreground">
                {t("matricule")} {student.matricule}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Badge variant="outline" className="bg-card px-3 py-1">
                  {thisYear?.class.name ?? tFees("notEnrolled")}
                </Badge>
                {thisYear && thisYear.status !== "active" && (
                  <Badge variant="secondary" className="px-3 py-1">
                    {t(`status.${thisYear.status}`)}
                  </Badge>
                )}
              </div>
            </div>
          </div>
          {canManage && (
            <div className="flex flex-wrap gap-2 max-sm:w-full">
              <a
                href={`/students/${id}/certificate`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-primary/65 bg-card px-4 text-sm font-semibold whitespace-nowrap text-brand-ink transition-colors hover:bg-brand-soft max-sm:flex-1"
              >
                <FileText aria-hidden className="size-4" />
                {tExports("certificate")}
              </a>
              {currentYear && (
                <EditStudentButton
                  student={{
                    id,
                    matricule: student.matricule,
                    firstName: student.firstName,
                    lastName: student.lastName,
                    dob: student.dob,
                    pob: student.pob,
                    gender: student.gender,
                    address: student.address,
                    fatherName: student.fatherName,
                    motherName: student.motherName,
                    photoVersion,
                    classId: thisYear?.classId ?? null,
                  }}
                  classes={classes.map(({ section, ...c }) => ({
                    ...c,
                    section: section.code,
                  }))}
                />
              )}
            </div>
          )}
        </div>
      </section>

      <RecordTabs
        panels={{
          profile: (
            <div className="flex flex-col gap-6">
              <div
                className={cn(
                  "grid gap-4 sm:grid-cols-2",
                  fees && "lg:grid-cols-3"
                )}
              >
                <RecordTile
                  tab="life"
                  label={tPortal("children.absences")}
                  value={tPortal("children.absenceDays", {
                    count: absences.length,
                  })}
                  hint={
                    unjustified > 0
                      ? tPortal("children.unjustified", { count: unjustified })
                      : undefined
                  }
                  alert
                />
                <RecordTile
                  tab="life"
                  label={tPortal("attendance.sanctions")}
                  value={format.number(sanctions.length)}
                />
                {fees && (
                  <RecordTile
                    tab="fees"
                    label={tFees(fees.balance < 0 ? "credit" : "balance")}
                    value={money(Math.abs(fees.balance))}
                    hint={
                      fees.installments.overdueAmount > 0
                        ? tFees("overdueAmount", {
                            amount: money(fees.installments.overdueAmount),
                          })
                        : undefined
                    }
                    alert
                  />
                )}
              </div>
              <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
                <GuardiansManager
                  studentId={id}
                  guardians={guardians.map(
                    ({ guardian: g, relationship, isPrimary }) => ({
                      id: g.id,
                      firstName: g.firstName,
                      lastName: g.lastName,
                      phone: g.phone,
                      email: g.email,
                      relationship,
                      isPrimary,
                    })
                  )}
                  canAdd={canManage}
                  canEdit={canEdit}
                />
                <div className="flex min-w-0 flex-col gap-6">
                  <Panel
                    title={tRecord("details")}
                    action={
                      canEdit && (
                        <EditDetailsButton
                          details={{
                            id,
                            dob: student.dob?.toISOString().slice(0, 10) ?? "",
                            pob: student.pob ?? "",
                            gender:
                              student.gender === "M" || student.gender === "F"
                                ? student.gender
                                : undefined,
                            address: student.address ?? "",
                            father_name: student.fatherName ?? "",
                            mother_name: student.motherName ?? "",
                          }}
                        />
                      )
                    }
                  >
                    <dl className="flex flex-col divide-y text-sm">
                      {details.map(({ label, value }) => (
                        <div
                          key={label}
                          className="flex items-baseline justify-between gap-4 py-3 first:pt-0 last:pb-0"
                        >
                          <dt className="text-muted-foreground">{label}</dt>
                          <dd className="min-w-0 text-end font-semibold wrap-break-word">
                            {value || (
                              <span className="font-normal text-muted-foreground">
                                {tRecord("notProvided")}
                              </span>
                            )}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </Panel>
                  <EnrollmentHistory
                    enrollments={enrollments.map((e) => ({
                      id: e.id,
                      className: e.class.name,
                      year: e.schoolYear.label,
                      status: e.status,
                    }))}
                    canManage={canManage}
                  />
                </div>
              </div>
            </div>
          ),
          report: (
            <ReportCardSection
              studentId={id}
              terms={terms}
              recordsByTerm={recordsByTerm}
              resultsByTerm={resultsByTerm}
              remarkLang={remarkLang}
              canManageRemark={
                canManageCouncil || profile.role === "enseignant"
              }
              canManageCouncil={canManageCouncil}
            />
          ),
          life: (
            <DisciplineSection
              studentId={id}
              absences={absences}
              sanctions={sanctions}
              lates={lates}
              missedLessons={missedLessons}
              canManage={["super_admin", "direction", "censeur"].includes(
                profile.role
              )}
            />
          ),
          fees:
            fees && currentYear ? (
              <div className="flex flex-col gap-6">
                <FeesSummary
                  totalDue={fees.totalDue}
                  totalPaid={fees.totalPaid}
                />
                <div className="grid items-start gap-6 lg:grid-cols-2">
                  <PaymentsSection
                    yearId={currentYear.id}
                    payments={fees.payments}
                  />
                  <div className="flex min-w-0 flex-col gap-6">
                    <InstallmentsSection
                      studentId={id}
                      schoolYearId={currentYear.id}
                      installments={fees.installments.rows}
                      overdueAmount={fees.installments.overdueAmount}
                    />
                    <Reductions
                      studentId={id}
                      yearId={currentYear.id}
                      reductions={fees.granted}
                      canManage
                    />
                    {/* Nothing to show until the school sets it up. */}
                    {(momoEnabled() || fees.transactions.length > 0) && (
                      <MomoSection
                        studentId={id}
                        schoolYearId={currentYear.id}
                        enabled={false}
                        transactions={fees.transactions}
                      />
                    )}
                  </div>
                </div>
              </div>
            ) : canSeeFees ? (
              <PortalEmpty message={tFees("noYear")} />
            ) : undefined,
        }}
      />
    </div>
  );
}
