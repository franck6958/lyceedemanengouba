import { getLocale, getTranslations } from "next-intl/server";
import { FileText, Presentation, Trophy } from "lucide-react";
import { Link } from "@/i18n/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  getPrintableTerms,
  getReportCardSendDates,
} from "@/lib/class-report-cards";
import { ReportCardsHelp } from "@/components/report-cards-help";
import { SendReportCardsButton } from "@/components/send-report-cards-button";
import { periodName } from "@/lib/names";

/** Report cards of a whole class: one PDF per term to print, and a button that
 *  tells the parents they are ready. Only render it for someone who passes canPrintClassReportCards. */
export async function ClassReportCards({
  klass,
  canDeliberate = false,
}: {
  klass: { id: string; name: string; schoolYearId: string; sectionId: string };
  /** Offers the class council, for those who may take its decisions. */
  canDeliberate?: boolean;
}) {
  const t = await getTranslations("classReportCards");
  const [locale, terms, sendDates] = await Promise.all([
    getLocale(),
    getPrintableTerms(klass),
    getReportCardSendDates(klass.id),
  ]);
  const format = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Douala",
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title", { name: klass.name })}</CardTitle>
        <CardDescription>
          {terms.length > 0 ? t("description") : t("noGrades")}
        </CardDescription>
        <div className="mt-2">
          <ReportCardsHelp className={klass.name} canDeliberate={canDeliberate} />
        </div>
      </CardHeader>
      {terms.length > 0 && (
        <CardContent className="flex flex-col divide-y">
          {terms.map((term) => {
            const sentAt = sendDates.get(term.id);
            return (
              <div
                key={term.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div>
                  <p className="font-semibold">{periodName(term.name, locale)}</p>
                  <p className="text-xs text-muted-foreground">
                    {sentAt
                      ? t("send.sentAt", { date: format.format(sentAt) })
                      : t("send.notSent")}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {canDeliberate && (
                    <Link
                      href={`/classes/${klass.id}/council?term=${term.id}`}
                      aria-label={`${t("council")} : ${periodName(term.name, locale)}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-transparent bg-brand-ink px-4 py-1.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 dark:text-[#140f22]"
                    >
                      <Presentation aria-hidden className="size-4" />
                      {t("council")}
                    </Link>
                  )}
                  <Link
                    href={`/classes/${klass.id}/honour-roll?term=${term.id}`}
                    aria-label={`${t("honourRoll")} : ${periodName(term.name, locale)}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-primary/65 bg-card px-4 py-1.5 text-sm font-semibold text-brand-ink transition-colors hover:bg-brand-soft dark:bg-transparent"
                  >
                    <Trophy aria-hidden className="size-4" />
                    {t("honourRoll")}
                  </Link>
                  <a
                    href={`/classes/${klass.id}/report-cards?termId=${term.id}`}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`${periodName(term.name, locale)} (PDF)`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-primary/65 bg-card px-4 py-1.5 text-sm font-semibold text-brand-ink transition-colors hover:bg-brand-soft dark:bg-transparent"
                  >
                    <FileText className="size-4" />
                    PDF
                  </a>
                  <SendReportCardsButton
                    classId={klass.id}
                    className={klass.name}
                    term={term}
                    alreadySent={!!sentAt}
                  />
                </div>
              </div>
            );
          })}
        </CardContent>
      )}
    </Card>
  );
}
