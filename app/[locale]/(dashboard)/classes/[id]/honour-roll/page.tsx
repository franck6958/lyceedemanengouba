import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, FileText, Trophy } from "lucide-react";
import { StudentPhoto } from "@/components/child-links";
import { EmptyState } from "@/components/empty-state";
import { PagedTable } from "@/components/paged-list";
import { initialsOf, RowTile } from "@/components/row-tile";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { INTERNAL_ROLES, requireRole } from "@/lib/auth/session";
import {
  canPrintClassReportCards,
  getPrintableTerms,
} from "@/lib/class-report-cards";
import { getHonourRoll } from "@/lib/honour-roll";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";
import { CertificatesPanel } from "./certificates-panel";
import { PaperConsent } from "./paper-consent";
import { periodName } from "@/lib/names";

// Validating the grades writes to the parents after the answer.
export const maxDuration = 60;

/** The students a class council distinguished, and who may be on the poster. */
export default async function HonourRollPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ term?: string }>;
}) {
  const profile = await requireRole(...INTERNAL_ROLES);
  const [{ id }, { term: termId }, t, tColumns, format, locale] = await Promise.all([
    params,
    searchParams,
    getTranslations("honourRoll"),
    getTranslations("columns"),
    getFormatter(),
    getLocale(),
  ]);
  const klass = await prisma.class.findFirst({
    where: { id, establishmentId: profile.establishmentId },
  });
  if (!klass || !canPrintClassReportCards(profile, klass)) notFound();
  const terms = await getPrintableTerms(klass);
  const term = termId ? terms.find((x) => x.id === termId) : terms.at(-1);
  if (!term) notFound();

  const students = await getHonourRoll(id, term.id);
  const shown = students.filter((s) => s.posterConsent).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link
          href={`/classes/${id}`}
          className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-semibold text-brand-ink hover:underline"
        >
          <ArrowLeft aria-hidden className="size-4" />
          {klass.name}
        </Link>
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-grad-soft p-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {t("title")}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {klass.name} · {periodName(term.name, locale)}
            </p>
          </div>
          {shown > 0 && (
            <Button asChild>
              <a
                href={`/classes/${id}/honour-roll/poster?term=${term.id}`}
                target="_blank"
                rel="noreferrer"
              >
                <FileText />
                {t("print", { count: shown })}
              </a>
            </Button>
          )}
        </section>
      </div>

      {terms.length > 1 && (
        <nav aria-label={t("terms")} className="flex flex-wrap gap-2">
          {terms.map((x) => (
            <Link
              key={x.id}
              href={`/classes/${id}/honour-roll?term=${x.id}`}
              aria-current={x.id === term.id ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center rounded-xl border bg-card px-4 text-sm font-semibold transition-colors",
                x.id === term.id
                  ? "border-transparent bg-brand-soft text-brand-ink"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {periodName(x.name, locale)}
            </Link>
          ))}
        </nav>
      )}

      <CertificatesPanel profile={profile} klass={klass} term={term} />

      <h2 className="text-lg font-bold">{t("posterTitle")}</h2>
      {students.length === 0 ? (
        <EmptyState
          icon={Trophy}
          title={t("emptyTitle")}
          text={t("emptyText")}
        />
      ) : (
        <>
          {shown < students.length && (
            <p className="rounded-2xl border bg-card px-5 py-4 text-sm shadow-sm">
              {t("missingConsent", { count: students.length - shown })}
            </p>
          )}
          <PagedTable
            // Another term starts again at the first page.
            key={term.id}
            label={t("posterTitle")}
            className="md:table-fixed"
            header={
              <TableHeader>
                <TableRow>
                  <TableHead className="max-md:rounded-e-[0.875rem]">
                    {tColumns("student")}
                  </TableHead>
                  <TableHead className="w-48 max-md:hidden">
                    {tColumns("distinction")}
                  </TableHead>
                  <TableHead className="w-32 text-end max-md:hidden">
                    {tColumns("average")}
                  </TableHead>
                  <TableHead className="w-60 max-md:hidden">
                    {tColumns("consent")}
                  </TableHead>
                </TableRow>
              </TableHeader>
            }
            rows={students.map((s) => {
            const average =
              s.average === null
                ? "—"
                : `${format.number(s.average, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / 20`;
            return (
              // On a phone, the parents' answer goes under the name.
              <TableRow
                key={s.id}
                className="max-md:flex max-md:flex-col"
              >
                <TableCell className="whitespace-normal max-md:pb-0">
                  <div className="flex items-center gap-3">
                    {s.photoUrl ? (
                      <StudentPhoto src={s.photoUrl} className="size-11 rounded-2xl" />
                    ) : (
                      <RowTile>{initialsOf(`${s.lastName} ${s.firstName}`)}</RowTile>
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold wrap-break-word">
                        {s.lastName} {s.firstName}
                      </p>
                      <p className="flex flex-wrap items-center gap-2 text-muted-foreground md:hidden">
                        <Badge>{t(`distinctions.${s.distinction}`)}</Badge>
                        {average}
                      </p>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="max-md:hidden">
                  <Badge>{t(`distinctions.${s.distinction}`)}</Badge>
                </TableCell>
                <TableCell className="text-end tabular-nums max-md:hidden">
                  {average}
                </TableCell>
                <TableCell className="whitespace-normal">
                  <PaperConsent
                    studentId={s.id}
                    name={`${s.lastName} ${s.firstName}`}
                    consent={s.posterConsent}
                  />
                </TableCell>
              </TableRow>
            );
            })}
          />
        </>
      )}
    </div>
  );
}
