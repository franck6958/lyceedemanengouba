import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { FileText } from "lucide-react";
import { initialsOf, RowTile } from "@/components/row-tile";
import { PagedTable } from "@/components/paged-list";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import {
  ADMIN_ROLES,
  COUNCIL_ROLES,
  type SessionProfile,
} from "@/lib/auth/session";
import { certificateAverage } from "@/lib/honour-certificate";
import { prisma } from "@/lib/prisma";
import { SendPendingButton, ValidateGradesButton } from "./certificates-buttons";
import { localName } from "@/lib/names";

/** The individual documents of a class for one term: the validation that makes
 *  them out, then who has one and whether the parents received it. */
export async function CertificatesPanel({
  profile,
  klass,
  term,
}: {
  profile: SessionProfile;
  klass: { id: string; name: string };
  term: { id: string; name: string };
}) {
  const key = { classId: klass.id, termId: term.id };
  const [t, tColumns, format, locale, validation, stamps, ungraded, honours] =
    await Promise.all([
      getTranslations("honourCertificates"),
      getTranslations("columns"),
      getFormatter(),
      getLocale(),
      prisma.gradeValidation.findUnique({ where: { classId_termId: key } }),
      prisma.schoolStamp.count({
        where: { establishmentId: profile.establishmentId },
      }),
      prisma.classSubject.findMany({
        where: {
          classId: klass.id,
          subject: {
            grades: {
              none: { classId: klass.id, sequence: { termId: term.id } },
            },
          },
        },
        select: { subject: { select: { nameFr: true, nameEn: true } } },
      }),
      prisma.honourCertificate.findMany({
        where: { ...key, revokedAt: null },
        select: {
          id: true,
          studentId: true,
          average: true,
          sentAt: true,
          student: {
            select: {
              firstName: true,
              lastName: true,
              _count: { select: { guardians: true } },
            },
          },
        },
        orderBy: [{ average: "desc" }, { student: { lastName: "asc" } }],
      }),
    ]);
  const mayValidate = COUNCIL_ROLES.includes(profile.role);
  const missing = ungraded
    .map(({ subject }) => localName(subject, locale))
    .join(", ");
  const pending = honours.filter(
    (h) => !h.sentAt && h.student._count.guardians > 0
  ).length;

  return (
    <>
    <section className="rounded-2xl border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-6">
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="text-lg font-bold">{t("panelTitle")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {validation
              ? t("validatedOn", {
                  date: format.dateTime(validation.validatedAt, {
                    dateStyle: "long",
                    timeZone: "Africa/Douala",
                  }),
                  count: honours.length,
                })
              : t("panelText")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!validation && mayValidate && stamps === 2 && (
            <ValidateGradesButton
              {...key}
              className={klass.name}
              termName={term.name}
              missing={missing}
            />
          )}
          {validation && mayValidate && pending > 0 && (
            <SendPendingButton {...key} count={pending} />
          )}
          {honours.length > 0 && (
            <Button asChild variant="outline">
              <a
                href={`/classes/${klass.id}/honour-roll/certificates?term=${term.id}`}
                target="_blank"
                rel="noreferrer"
              >
                <FileText />
                {t("printAll")}
              </a>
            </Button>
          )}
        </div>
      </div>

      {!validation && stamps < 2 && (
        <p className="border-t px-4 py-4 text-sm sm:px-6">
          {t("noStamps")}{" "}
          {ADMIN_ROLES.includes(profile.role) && (
            <Link
              href="/settings/establishment#stamps"
              className="font-semibold text-brand-ink underline underline-offset-4"
            >
              {t("addStamps")}
            </Link>
          )}
        </p>
      )}
      {!validation && missing && (
        <p className="border-t px-4 py-4 text-sm sm:px-6">
          {t("missingGrades", { subjects: missing })}
        </p>
      )}
    </section>
    {honours.length > 0 && (
      <PagedTable
        key={term.id}
        label={t("panelTitle")}
        className="table-fixed"
        header={
          <TableHeader>
            <TableRow>
              <TableHead>{tColumns("student")}</TableHead>
              <TableHead className="w-32 text-end max-md:hidden">
                {tColumns("average")}
              </TableHead>
              <TableHead className="w-60 max-md:hidden">
                {tColumns("sending")}
              </TableHead>
              <TableHead className="w-28 max-md:w-24">
                {tColumns("document")}
              </TableHead>
            </TableRow>
          </TableHeader>
        }
        rows={honours.map((h) => {
        const name = `${h.student.lastName} ${h.student.firstName}`;
        const average = `${certificateAverage(Number(h.average))} / 20`;
        const sending = (
          <Badge
            variant={h.sentAt ? "default" : "secondary"}
            className="shrink whitespace-normal"
          >
            {t(
              h.sentAt
                ? "sent"
                : h.student._count.guardians > 0
                  ? "notSent"
                  : "noParent"
            )}
          </Badge>
        );
        return (
          <TableRow key={h.id}>
            <TableCell className="whitespace-normal">
              <span className="flex items-center gap-3">
                <RowTile>{initialsOf(name)}</RowTile>
                <span className="min-w-0">
                  <span className="block font-semibold wrap-break-word">
                    {name}
                  </span>
                  <span className="mt-1 flex flex-wrap items-center gap-2 text-muted-foreground tabular-nums md:hidden">
                    {average}
                    {sending}
                  </span>
                </span>
              </span>
            </TableCell>
            <TableCell className="text-end tabular-nums max-md:hidden">
              {average}
            </TableCell>
            <TableCell className="whitespace-normal max-md:hidden">
              {sending}
            </TableCell>
            <TableCell className="py-1">
              <a
                href={`/students/${h.studentId}/honour-certificate?termId=${term.id}`}
                target="_blank"
                rel="noreferrer"
                aria-label={t("open", { name })}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border bg-card px-3 font-semibold text-brand-ink shadow-xs transition-colors hover:border-primary/50 hover:bg-brand-soft max-md:h-11"
              >
                <FileText aria-hidden className="size-4" />
                PDF
              </a>
            </TableCell>
          </TableRow>
        );
        })}
      />
    )}
    </>
  );
}
