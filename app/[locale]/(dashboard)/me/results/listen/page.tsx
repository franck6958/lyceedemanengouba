import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { LinkPending } from "@/components/link-pending";
import { Link, redirect } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { resolvePortalContext } from "@/lib/portal";
import { explainReport } from "@/lib/report-speech";
import { getPublishedTerms } from "@/lib/story";
import { getTermSummary } from "@/lib/term-summary";
import { ReportReader } from "./report-reader";
import { periodName } from "@/lib/names";

/** The report card explained aloud, for parents who would rather listen. */
export default async function ListenPage({
  searchParams,
}: {
  searchParams: Promise<{ child?: string; term?: string }>;
}) {
  const profile = await requireRole("eleve", "parent");
  const [{ child, term }, t, locale] = await Promise.all([
    searchParams,
    getTranslations("listen"),
    getLocale(),
  ]);
  const { active } = await resolvePortalContext(profile, child);
  // As for the story: nothing before the school has sent the report card.
  const published = active ? await getPublishedTerms(active.id) : [];
  const summary =
    active && published.some((p) => p.id === term)
      ? await getTermSummary(active, term!)
      : null;
  if (!active || !summary) {
    return redirect({ href: "/me/results", locale });
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <Link
        href={`/me/results?child=${active.id}`}
        className="inline-flex items-center gap-1.5 self-start py-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <LinkPending>
          <ArrowLeft aria-hidden className="size-4" />
        </LinkPending>
        {t("back")}
      </Link>
      <section className="rounded-2xl border bg-grad-soft p-5 sm:p-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {t("title")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {active.lastName} {active.firstName} · {summary.className} ·{" "}
          {periodName(summary.termName, locale)}
        </p>
      </section>
      <ReportReader
        texts={{
          fr: explainReport(summary, "fr"),
          en: explainReport(summary, "en"),
        }}
        initial={locale === "en" ? "en" : "fr"}
      />
    </div>
  );
}
