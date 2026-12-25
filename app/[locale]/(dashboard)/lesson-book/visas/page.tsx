import { CircleCheck } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { BookFilters } from "@/components/lesson-book/filters";
import { requireRole } from "@/lib/auth/session";
import { filtersOf } from "@/lib/lesson-book/page";
import { getFilterOptions, getVisaQueue } from "@/lib/lesson-book/queries";
import { VisaQueue } from "./visa-queue";

export default async function VisasPage({
  searchParams,
}: PageProps<"/[locale]/lesson-book/visas">) {
  const profile = await requireRole("censeur");
  const [query, t, locale] = await Promise.all([
    searchParams,
    getTranslations("lessonBook"),
    getLocale(),
  ]);
  const [{ rows, corrections }, options] = await Promise.all([
    getVisaQueue(profile, locale, filtersOf(query)),
    getFilterOptions(profile, locale),
  ]);
  return (
    <>
      <BookFilters
        classes={options.classes}
        subjects={options.subjects}
        pairs={options.pairs}
        teachers={options.teachers}
        sequences={options.sequences}
      />
      {rows.length + corrections.length === 0 ? (
        <EmptyState
          icon={CircleCheck}
          title={t("noVisaTitle")}
          text={t("noVisa")}
        />
      ) : (
        <VisaQueue rows={rows} corrections={corrections} />
      )}
    </>
  );
}
