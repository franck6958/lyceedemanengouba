import { getTranslations } from "next-intl/server";
import { DashboardShell, type ShellNavItem } from "@/components/dashboard-shell";
import { NotificationBell } from "@/components/notification-bell";
import { ConfirmProvider } from "@/components/ui/confirm-dialog";
import { ADMIN_ROLES, INTERNAL_ROLES, requireSession } from "@/lib/auth/session";
import { NAV_ITEMS } from "@/lib/nav";
import { getUnreadNotifications } from "@/lib/notifications/inbox";
import { getPortalGuardian } from "@/lib/portal";
import { prisma } from "@/lib/prisma";
import { getPhotoUrl } from "@/lib/profile-photo";

function initialsFromEmail(email: string | null): string {
  const local = (email ?? "").split("@")[0] ?? "";
  const parts = local.split(/[.\-_+]/).filter(Boolean);
  const letters =
    parts.length >= 2
      ? parts[0][0] + parts[1][0]
      : local.slice(0, 2) || "?";
  return letters.toUpperCase();
}

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await requireSession();
  const t = await getTranslations();
  const [guardian, photoUrl] = await Promise.all([
    getPortalGuardian(profile),
    getPhotoUrl(profile.id),
  ]);

  const pendingRequests = ADMIN_ROLES.some((role) => role === profile.role)
    ? await prisma.accountRequest.count({
        where: { establishmentId: profile.establishmentId },
      })
    : 0;

  const items: ShellNavItem[] = NAV_ITEMS.filter((item) =>
    item.roles.includes(profile.role)
  ).map(({ href, labelKey, icon, group }) => ({
    href,
    labelKey,
    icon,
    group,
    badge: href === "/settings/users" ? pendingRequests : 0,
  }));

  return (
    <ConfirmProvider>
      <DashboardShell
        brand={{ name: t("app.name"), tagline: t("app.tagline") }}
        user={{
          name: guardian
          ? `${guardian.firstName} ${guardian.lastName}`
          : (profile.email ?? "—"),
        email: profile.email ?? "—",
          roleKey: profile.role,
          photoUrl,
          initials: guardian
          ? `${guardian.firstName.charAt(0)}${guardian.lastName.charAt(0)}`.toUpperCase()
          : initialsFromEmail(profile.email),
        }}
        items={items}
        searchRecords={INTERNAL_ROLES.includes(profile.role)}
        headerAction={
          profile.role === "parent" && (
            <NotificationBell initial={await getUnreadNotifications(profile)} />
          )
        }
      >
        {children}
      </DashboardShell>
    </ConfirmProvider>
  );
}
