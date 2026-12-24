import { getLocale, getTranslations } from "next-intl/server";
import {
  BookOpen,
  CalendarCheck,
  ChevronRight,
  GraduationCap,
  Library,
  type LucideIcon,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import { navIcon } from "@/components/nav-icons";
import { LinkPending } from "@/components/link-pending";
import { StatTile } from "@/components/stat-tile";
import { ChildLinks } from "@/components/child-links";
import { chipTone } from "@/lib/chip-tone";
import { cn } from "@/lib/utils";
import { requireSession } from "@/lib/auth/session";
import { getChildren, getPortalGuardian } from "@/lib/portal";
import { prisma } from "@/lib/prisma";
import { computeEstablishmentStats } from "@/lib/stats";
import { NAV_ITEMS } from "@/lib/nav";

type Tile = { icon: LucideIcon; label: string; value: string };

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

  const isParent = profile.role === "parent";
  const [guardian, children] = await Promise.all([
    getPortalGuardian(profile),
    getChildren(profile),
  ]);
  const name = guardian
    ? `${guardian.firstName} ${guardian.lastName}`
    : displayName(profile.email) || t("app.name");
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
        { icon: GraduationCap, label: tt("students"), value: String(stats.studentCount) },
        { icon: Users, label: tt("staff"), value: String(stats.staffCount) },
        { icon: Wallet, label: tt("feeCollection"), value: pct(stats.feeCollectionRate) },
      ];
    } else if (profile.role === "censeur") {
      tiles = [
        { icon: GraduationCap, label: tt("students"), value: String(stats.studentCount) },
        { icon: TrendingUp, label: tt("passRate"), value: pct(stats.overallPassRate) },
        {
          icon: CalendarCheck,
          label: tt("justifiedAbsences"),
          value: pct(stats.absenceJustificationRate),
        },
      ];
    } else {
      tiles = [
        { icon: GraduationCap, label: tt("students"), value: String(stats.studentCount) },
        { icon: Users, label: tt("staff"), value: String(stats.staffCount) },
        { icon: TrendingUp, label: tt("passRate"), value: pct(stats.overallPassRate) },
        { icon: Wallet, label: tt("feeCollection"), value: pct(stats.feeCollectionRate) },
      ];
    }
  } else if (profile.role === "enseignant" && profile.staffId) {
    const assignments = await prisma.staffAssignment.findMany({
      where: { staffId: profile.staffId },
      select: { classId: true, subjectId: true },
    });
    tiles = [
      {
        icon: BookOpen,
        label: tt("myClasses"),
        value: String(new Set(assignments.map((a) => a.classId)).size),
      },
      {
        icon: Library,
        label: tt("mySubjects"),
        value: String(new Set(assignments.map((a) => a.subjectId)).size),
      },
    ];
  }

  return (
    <div className="flex flex-col gap-8">
      {/* Welcome */}
      <section className="flex flex-col gap-2">
        <p className="eyebrow">
          {isParent ? t("dashboard.parent.eyebrow") : t(`roles.${profile.role}`)}
        </p>
        <h1 className="text-[1.7rem] font-bold leading-tight tracking-[-0.03em] sm:text-[2rem]">
          {t("dashboard.welcome", { name })}
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          {t(isParent ? "dashboard.parent.subtitle" : "dashboard.subtitle")}
        </p>
        <p className="text-sm text-muted-foreground first-letter:uppercase">
          {today}
        </p>
      </section>

      {/* Role KPIs */}
      {tiles.length > 0 && (
        <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {tiles.map((tile, i) => (
            <StatTile key={tile.label} tone={i} {...tile} />
          ))}
        </section>
      )}

      {isParent && <ChildLinks items={children} />}

      {/* Quick access */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-xl font-bold tracking-tight">
            {t("dashboard.quickAccessTitle")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t(
              isParent
                ? "dashboard.parent.quickAccessSubtitle"
                : "dashboard.quickAccessSubtitle"
            )}
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shortcuts.map((item, i) => {
            const Icon = navIcon(item.icon);
            return (
              <Link
                key={item.href}
                href={item.href}
                className="group relative flex flex-col gap-4 rounded-2xl border bg-card p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md"
              >
                <span
                  className={cn(
                    "grid size-11 place-items-center rounded-2xl",
                    chipTone(i)
                  )}
                >
                  <LinkPending>
                    <Icon className="size-5" />
                  </LinkPending>
                </span>
                <div className="pr-6">
                  <h3 className="font-bold tracking-tight">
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
