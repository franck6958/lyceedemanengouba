import { getLocale, getTranslations } from "next-intl/server";
import {
  CalendarCheck,
  Download,
  GraduationCap,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { StatTile } from "@/components/stat-tile";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole, ADMIN_ROLES } from "@/lib/auth/session";
import { computeEstablishmentStats } from "@/lib/stats";
import { localName } from "@/lib/names";

function formatPercent(value: number | null) {
  return value === null ? "—" : `${value.toFixed(0)} %`;
}

function PassBar({
  label,
  passRate,
  detail,
}: {
  label: string;
  passRate: number | null;
  detail: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground">{detail}</span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-grad-brand"
          style={{ width: `${passRate ?? 0}%` }}
        />
      </div>
    </div>
  );
}

export default async function StatsPage() {
  const profile = await requireRole(...ADMIN_ROLES);
  const stats = await computeEstablishmentStats(profile.establishmentId);
  const t = await getTranslations("stats");
  const tx = await getTranslations("exports");
  const locale = await getLocale();
  const localized = (o: { nameFr: string; nameEn: string }) =>
    localName(o, locale);

  return (
    <div className="flex flex-col gap-6">
      {stats.hasCurrentYear && (
        <div className="flex justify-end">
          {/* Download endpoint (route handler), not a page — a plain anchor is correct. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href="/stats/export"
            className="inline-flex items-center gap-1.5 rounded-full border border-primary/65 bg-card px-4 py-1.5 text-sm font-semibold text-brand-ink transition-colors hover:bg-brand-soft dark:bg-transparent"
          >
            <Download className="size-4" />
            {tx("excel")}
          </a>
        </div>
      )}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <StatTile
          icon={GraduationCap}
          tone={0}
          label={t("students")}
          value={stats.studentCount.toString()}
        />
        <StatTile
          icon={Users}
          tone={1}
          label={t("staff")}
          value={stats.staffCount.toString()}
        />
        <StatTile
          icon={TrendingUp}
          tone={2}
          label={t("passRate")}
          value={formatPercent(stats.overallPassRate)}
        />
        <StatTile
          icon={CalendarCheck}
          tone={3}
          label={t("justifiedAbsences")}
          value={formatPercent(stats.absenceJustificationRate)}
        />
        <StatTile
          icon={Wallet}
          tone={0}
          label={t("feeCollection")}
          value={formatPercent(stats.feeCollectionRate)}
        />
      </div>

      {!stats.hasCurrentYear && (
        <Card>
          <CardContent className="pt-6 text-sm text-muted-foreground">
            {t("noCurrentYear")}
          </CardContent>
        </Card>
      )}

      {stats.hasCurrentYear && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">{t("byClass")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {stats.classStats.length === 0 && (
                <p className="text-sm text-muted-foreground">{t("noClass")}</p>
              )}
              {stats.classStats.map((c) => (
                <PassBar
                  key={c.classId}
                  label={c.className}
                  passRate={c.passRate}
                  detail={
                    c.passRate === null
                      ? t("noGrades")
                      : `${formatPercent(c.passRate)} (${c.gradedCount}/${c.studentCount})`
                  }
                />
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">{t("bySection")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {stats.sectionStats.length === 0 && (
                <p className="text-sm text-muted-foreground">{t("noSection")}</p>
              )}
              {stats.sectionStats.map((s) => (
                <PassBar
                  key={s.code}
                  label={localized(s)}
                  passRate={s.passRate}
                  detail={
                    s.passRate === null
                      ? t("noGrades")
                      : `${formatPercent(s.passRate)} · ${s.studentCount}`
                  }
                />
              ))}
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-sm">{t("bySubject")}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              {stats.subjectStats.length === 0 && (
                <p className="text-sm text-muted-foreground">{t("noGrades")}</p>
              )}
              {stats.subjectStats.map((s) => (
                <PassBar
                  key={s.subjectId}
                  label={localized(s)}
                  passRate={s.passRate}
                  detail={
                    s.passRate === null
                      ? t("noGrades")
                      : `${formatPercent(s.passRate)} (${s.gradedCount})`
                  }
                />
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
