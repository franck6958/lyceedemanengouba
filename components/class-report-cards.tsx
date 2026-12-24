import { getTranslations } from "next-intl/server";
import { FileText } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getPrintableTerms } from "@/lib/class-report-cards";

/** Links to the report cards of a whole class, one PDF per term. Only render
 *  it for someone who passes canPrintClassReportCards. */
export async function ClassReportCards({
  klass,
}: {
  klass: { id: string; name: string; schoolYearId: string; sectionId: string };
}) {
  const t = await getTranslations("classReportCards");
  const terms = await getPrintableTerms(klass);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title", { name: klass.name })}</CardTitle>
        <CardDescription>
          {terms.length > 0 ? t("description") : t("noGrades")}
        </CardDescription>
      </CardHeader>
      {terms.length > 0 && (
        <CardContent className="flex flex-wrap gap-2">
          {terms.map((term) => (
            <a
              key={term.id}
              href={`/classes/${klass.id}/report-cards?termId=${term.id}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-primary/65 bg-card px-4 py-1.5 text-sm font-semibold text-brand-ink transition-colors hover:bg-brand-soft dark:bg-transparent"
            >
              <FileText className="size-4" />
              {term.name} (PDF)
            </a>
          ))}
        </CardContent>
      )}
    </Card>
  );
}
