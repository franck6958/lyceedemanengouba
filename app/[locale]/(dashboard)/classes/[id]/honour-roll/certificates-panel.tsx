import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import {
  ADMIN_ROLES,
  COUNCIL_ROLES,
  type SessionProfile,
} from "@/lib/auth/session";
import { certificateAverage } from "@/lib/honour-certificate";
import { prisma } from "@/lib/prisma";
import { SendPendingButton, ValidateGradesButton } from "./certificates-buttons";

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
  const [t, format, locale, validation, stamps, ungraded, honours] =
    await Promise.all([
      getTranslations("honourCertificates"),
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
    .map(({ subject }) => (locale === "en" ? subject.nameEn : subject.nameFr))
    .join(", ");
  const pending = honours.filter(
    (h) => !h.sentAt && h.student._count.guardians > 0
  ).length;

  return (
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

      {honours.length > 0 && (
        <ul className="divide-y border-t">
          {honours.map((h) => {
            const name = `${h.student.lastName} ${h.student.firstName}`;
            return (
              <li
                key={h.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6"
              >
                <p className="min-w-0 flex-1 basis-44 font-semibold wrap-break-word">
                  {name}
                </p>
                <span className="text-sm tabular-nums">
                  {certificateAverage(Number(h.average))} / 20
                </span>
                <Badge variant={h.sentAt ? "default" : "secondary"}>
                  {t(
                    h.sentAt
                      ? "sent"
                      : h.student._count.guardians > 0
                        ? "notSent"
                        : "noParent"
                  )}
                </Badge>
                <a
                  href={`/students/${h.studentId}/honour-certificate?termId=${term.id}`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={t("open", { name })}
                  className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-ink hover:underline"
                >
                  <FileText aria-hidden className="size-4" />
                  PDF
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
