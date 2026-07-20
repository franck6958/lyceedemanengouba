import { getTranslations } from "next-intl/server";
import { Download } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole, ADMIN_ROLES } from "@/lib/auth/session";
import { computeEstablishmentStats } from "@/lib/stats";

function formatPercent(value: number | null) {
  return value === null ? "—" : `${value.toFixed(0)} %`;
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardContent className="pt-6">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="text-2xl font-semibold">{value}</p>
      </CardContent>
    </Card>
  );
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
      <div className="h-2 w-full rounded-full bg-muted">
        <div
          className="h-2 rounded-full bg-primary"
          style={{ width: `${passRate ?? 0}%` }}
        />
      </div>
    </div>
  );
}

export default async function StatsPage() {
  const profile = await requireRole(...ADMIN_ROLES);
  const stats = await computeEstablishmentStats(profile.establishmentId);
  const t = await getTranslations("exports");

  return (
    <div className="flex flex-col gap-6">
      {stats.hasCurrentYear && (
        <div className="flex justify-end">
          {/* Download endpoint (route handler), not a page — a plain anchor is correct. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href="/stats/export"
            className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors hover:bg-accent"
          >
            <Download className="size-4" />
            {t("excel")}
          </a>
        </div>
      )}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <StatTile label="Élèves" value={stats.studentCount.toString()} />
        <StatTile label="Personnel" value={stats.staffCount.toString()} />
        <StatTile
          label="Taux de réussite"
          value={formatPercent(stats.overallPassRate)}
        />
        <StatTile
          label="Absences justifiées"
          value={formatPercent(stats.absenceJustificationRate)}
        />
        <StatTile
          label="Recouvrement des frais"
          value={formatPercent(stats.feeCollectionRate)}
        />
      </div>

      {!stats.hasCurrentYear && (
        <Card>
          <CardContent className="pt-6 text-sm text-muted-foreground">
            Définissez une année scolaire courante dans Administration &gt;
            Établissement pour voir les statistiques par classe.
          </CardContent>
        </Card>
      )}

      {stats.hasCurrentYear && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">
                Taux de réussite par classe
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {stats.classStats.length === 0 && (
                <p className="text-sm text-muted-foreground">Aucune classe.</p>
              )}
              {stats.classStats.map((c) => (
                <PassBar
                  key={c.classId}
                  label={c.className}
                  passRate={c.passRate}
                  detail={
                    c.passRate === null
                      ? `Aucune note (${c.studentCount} élève${c.studentCount > 1 ? "s" : ""})`
                      : `${formatPercent(c.passRate)} (${c.gradedCount}/${c.studentCount} notés)`
                  }
                />
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">
                Taux de réussite par section
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {stats.sectionStats.length === 0 && (
                <p className="text-sm text-muted-foreground">Aucune section.</p>
              )}
              {stats.sectionStats.map((s) => (
                <PassBar
                  key={s.code}
                  label={s.nameFr}
                  passRate={s.passRate}
                  detail={
                    s.passRate === null
                      ? `Aucune note (${s.studentCount} élèves)`
                      : `${formatPercent(s.passRate)} (${s.studentCount} élèves)`
                  }
                />
              ))}
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-sm">
                Taux de réussite par matière
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              {stats.subjectStats.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  Aucune note saisie.
                </p>
              )}
              {stats.subjectStats.map((s) => (
                <PassBar
                  key={s.subjectId}
                  label={s.nameFr}
                  passRate={s.passRate}
                  detail={
                    s.passRate === null
                      ? "Aucune note"
                      : `${formatPercent(s.passRate)} (${s.gradedCount} notés)`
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
