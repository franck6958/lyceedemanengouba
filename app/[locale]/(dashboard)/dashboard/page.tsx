import { getLocale, getTranslations } from "next-intl/server";
import { ChevronRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { navIcon } from "@/components/nav-icons";
import { requireSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { computeEstablishmentStats } from "@/lib/stats";
import { NAV_ITEMS } from "@/lib/nav";

type Tile = { label: string; value: string };

function displayName(email: string | null): string {
  const local = (email ?? "").split("@")[0] ?? "";
  if (!local) return "";
  return local
    .split(/[.\-_+]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export default async function DashboardPage() {
  const profile = await requireSession();
  const t = await getTranslations();
  const locale = await getLocale();

  const name = displayName(profile.email) || t("app.name");
  const today = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  const shortcuts = NAV_ITEMS.filter(
    (item) => item.href !== "/dashboard" && item.roles.includes(profile.role)
  );

  // Role-specific KPI strip.
  const tt = (k: string) => t(`dashboard.tiles.${k}`);
  const pct = (v: number | null) => (v === null ? "—" : `${v.toFixed(0)} %`);
  let tiles: Tile[] = [];

  if (
    ["super_admin", "direction", "secretariat", "censeur"].includes(profile.role)
  ) {
    const stats = await computeEstablishmentStats(profile.establishmentId);
    if (profile.role === "secretariat") {
      tiles = [
        { label: tt("students"), value: String(stats.studentCount) },
        { label: tt("staff"), value: String(stats.staffCount) },
        { label: tt("feeCollection"), value: pct(stats.feeCollectionRate) },
      ];
    } else if (profile.role === "censeur") {
      tiles = [
        { label: tt("students"), value: String(stats.studentCount) },
        { label: tt("passRate"), value: pct(stats.overallPassRate) },
        {
          label: tt("justifiedAbsences"),
          value: pct(stats.absenceJustificationRate),
        },
      ];
    } else {
      tiles = [
        { label: tt("students"), value: String(stats.studentCount) },
        { label: tt("staff"), value: String(stats.staffCount) },
        { label: tt("passRate"), value: pct(stats.overallPassRate) },
        { label: tt("feeCollection"), value: pct(stats.feeCollectionRate) },
      ];
    }
  } else if (profile.role === "enseignant" && profile.staffId) {
    const assignments = await prisma.staffAssignment.findMany({
      where: { staffId: profile.staffId },
      select: { classId: true, subjectId: true },
    });
    tiles = [
      {
        label: tt("myClasses"),
        value: String(new Set(assignments.map((a) => a.classId)).size),
      },
      {
        label: tt("mySubjects"),
        value: String(new Set(assignments.map((a) => a.subjectId)).size),
      },
    ];
  }

  return (
    <div className="flex flex-col gap-8">
      {/* Welcome hero */}
      <section className="relative overflow-hidden rounded-2xl bg-brand-gradient p-6 text-primary-foreground shadow-lg sm:p-8">
        <div aria-hidden className="absolute inset-0 bg-dots opacity-[0.15]" />
        <div
          aria-hidden
          className="absolute -right-16 -top-20 size-72 rounded-full bg-white/15 blur-3xl"
        />
        <div className="relative flex flex-col gap-4">
          <p className="text-sm text-primary-foreground/70 first-letter:uppercase">
            {today}
          </p>
          <div className="flex flex-col gap-2">
            <h1 className="font-serif text-2xl font-medium tracking-tight sm:text-3xl">
              {t("dashboard.welcome", { name })}
            </h1>
            <p className="max-w-xl text-sm text-primary-foreground/80">
              {t("dashboard.subtitle")}
            </p>
          </div>
          <span className="w-fit rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-medium">
            {t(`roles.${profile.role}`)}
          </span>
        </div>
      </section>

      {/* Role KPIs */}
      {tiles.length > 0 && (
        <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {tiles.map((tile) => (
            <div
              key={tile.label}
              className="rounded-xl border bg-card p-4 shadow-sm"
            >
              <p className="text-sm text-muted-foreground">{tile.label}</p>
              <p className="mt-1 text-2xl font-semibold">{tile.value}</p>
            </div>
          ))}
        </section>
      )}

      {/* Quick access */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-lg font-semibold tracking-tight">
            {t("dashboard.quickAccessTitle")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t("dashboard.quickAccessSubtitle")}
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shortcuts.map((item) => {
            const Icon = navIcon(item.icon);
            return (
              <Link
                key={item.href}
                href={item.href}
                className="group relative flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md"
              >
                <span className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15 transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                  <Icon className="size-5" />
                </span>
                <div className="pr-6">
                  <h3 className="font-semibold tracking-tight">
                    {t(`nav.${item.labelKey}`)}
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {t(`nav.desc.${item.labelKey}`)}
                  </p>
                </div>
                <ChevronRight className="absolute right-4 top-5 size-4 text-muted-foreground/40 transition-all group-hover:translate-x-0.5 group-hover:text-primary" />
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
