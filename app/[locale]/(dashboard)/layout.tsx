import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { ClassSync } from "@/components/briefcase/class/sync";
import { DashboardShell, type ShellNavItem } from "@/components/dashboard-shell";
import { MENU_COOKIE } from "@/components/menu-state";
import { LessonSync } from "@/components/lesson-book/sync";
import { NotificationBell } from "@/components/notification-bell";
import { SecondStepReminder } from "@/components/second-step-reminder";
import { ConfirmProvider } from "@/components/ui/confirm-dialog";
import { shouldHaveSecondFactor } from "@/lib/auth/second-factor";
import { ADMIN_ROLES, INTERNAL_ROLES, requireAccount } from "@/lib/auth/session";
import { isRecentUpdate, NAV_ITEMS } from "@/lib/nav";
import { getOwnIdentityPhoto } from "@/lib/portal";
import { prisma } from "@/lib/prisma";
import { getPhotoUrl } from "@/lib/profile-photo";
import { getOwnName } from "@/lib/user-name";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await requireAccount();
  const menuClosed = (await cookies()).get(MENU_COOKIE)?.value === "closed";
  // All at once: every page waits for this.
  const [t, own, photoUrl, identityPhoto, pendingRequests, secondStep] = await Promise.all([
    getTranslations(),
    getOwnName(profile),
    getPhotoUrl(profile.id),
    getOwnIdentityPhoto(profile),
    ADMIN_ROLES.includes(profile.role)
      ? prisma.accountRequest.count({
          where: { establishmentId: profile.establishmentId },
        })
      : 0,
    shouldHaveSecondFactor(profile.role)
      ? prisma.secondFactor.count({
          where: { userId: profile.id, enabledAt: { not: null } },
        })
      : 1,
  ]);

  const items: ShellNavItem[] = NAV_ITEMS.filter((item) =>
    item.roles.includes(profile.role)
  ).map((item) => ({
    href: item.href,
    labelKey: item.labelKey,
    icon: item.icon,
    group: item.group,
    badge: item.href === "/settings/users" ? pendingRequests : 0,
    updated: isRecentUpdate(item),
  }));

  return (
    <ConfirmProvider>
      <DashboardShell
        brand={{ name: t("app.name"), tagline: t("app.tagline") }}
        user={{
          name: own.name,
          email: profile.email ?? "—",
          roleKey: profile.role,
          photoUrl: photoUrl ?? identityPhoto,
          initials: own.initials,
        }}
        items={items}
        menuClosed={menuClosed}
        searchRecords={INTERNAL_ROLES.includes(profile.role)}
        headerAction={<NotificationBell showAll={profile.role === "parent"} />}
      >
        {profile.role === "enseignant" && profile.staffId && (
          <>
            <LessonSync user={profile.id} />
            <ClassSync user={profile.id} />
          </>
        )}
        {secondStep === 0 && <SecondStepReminder />}
        {children}
      </DashboardShell>
    </ConfirmProvider>
  );
}
