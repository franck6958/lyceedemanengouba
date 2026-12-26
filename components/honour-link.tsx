import { getLocale, getTranslations } from "next-intl/server";
import { ChevronRight, Trophy } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getStudentHonours } from "@/lib/honour-certificates";
import { periodName } from "@/lib/names";

/** Leads to the student's rolls of honour, when there is one. */
export async function HonourLink({ studentId }: { studentId: string }) {
  const [t, honours, locale] = await Promise.all([
    getTranslations("honourCertificates"),
    getStudentHonours(studentId),
    getLocale(),
  ]);
  if (honours.length === 0) return null;
  return (
    <Link
      href={`/me/honour-roll?child=${studentId}`}
      className="flex min-h-14 items-center gap-3 rounded-2xl border bg-card px-4 py-3 shadow-sm outline-none transition-colors hover:bg-brand-soft focus-visible:ring-[3px] focus-visible:ring-ring"
    >
      <Trophy aria-hidden className="size-6 shrink-0 text-gold" />
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{t("title")}</span>
        <span className="block text-sm text-muted-foreground">
          {honours.map((h) => periodName(h.term.name, locale)).join(" · ")}
        </span>
      </span>
      <ChevronRight aria-hidden className="size-5 text-muted-foreground" />
    </Link>
  );
}
