import { Suspense } from "react";
import { getFormatter, getTranslations } from "next-intl/server";
import { BellRing, ChevronRight } from "lucide-react";
import { ChildAvatar } from "@/components/child-links";
import { HolidayNotice } from "@/components/holidays";
import { HomeworkNotice } from "@/components/homework-notice";
import { EventNotice } from "@/components/school-events";
import { LinkPending } from "@/components/link-pending";
import { navIcon } from "@/components/nav-icons";
import { PortalEmpty } from "@/components/portal-empty";
import { StoryLink } from "@/components/story-link";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import type { SessionProfile } from "@/lib/auth/session";
import { getInbox } from "@/lib/notifications/inbox";
import { getChildren } from "@/lib/portal";
import { getOwnName } from "@/lib/user-name";
import { cn } from "@/lib/utils";
import { ChildPhonePanel } from "./child-phone-panel";
import { ChildTabs } from "./child-tabs";
import {
  HomeHeader,
  LatestAnnouncements,
  SectionTitle,
  StudentFigures,
} from "./home-parts";

/**
 * Parents' home: how each child is doing, then what the school sent. Every
 * figure opens its detail for that child, so there is nothing to select.
 */
export async function ParentDashboard({ profile }: { profile: SessionProfile }) {
  const [t, own, children] = await Promise.all([
    getTranslations("dashboard"),
    getOwnName(profile),
    getChildren(profile),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <HomeHeader name={own.name} />
      <HolidayNotice establishmentId={profile.establishmentId} />
      <EventNotice profile={profile} />
      <HomeworkNotice profile={profile} />

      {children.length > 0 && (
        <Suspense>
          <div className="grid gap-4 empty:hidden md:grid-cols-2">
            {children.map((child, i) => (
              <StoryLink key={child.id} child={child} tone={i} />
            ))}
          </div>
        </Suspense>
      )}

      <section className="flex flex-col gap-4">
        <SectionTitle
          title={t("home.childrenTitle")}
          href="/me/children"
          link={children.length > 0 ? t("home.childrenLink") : null}
        />
        {children.length === 0 ? (
          <PortalEmpty message={t("home.noChildren")} />
        ) : (
          <>
            <ChildTabs
              label={t("home.chooseChild")}
              items={children.map((child) => ({
                id: child.id,
                name: child.firstName,
                panel: (
                  <ChildPhonePanel
                    child={child}
                    establishmentId={profile.establishmentId}
                  />
                ),
              }))}
            />
            {children.map((child, i) => (
              <article
                key={child.id}
                className="flex flex-col gap-4 rounded-2xl border bg-card p-4 shadow-sm max-md:hidden sm:p-5 xl:flex-row xl:items-center xl:gap-6"
              >
                <div className="flex items-center gap-3 xl:w-52 xl:shrink-0">
                  <ChildAvatar child={child} tone={i} />
                  <div className="min-w-0">
                    <h3 className="font-bold tracking-tight">
                      {child.lastName} {child.firstName}
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      {child.class?.name ?? t("home.notEnrolled")}
                    </p>
                  </div>
                </div>
                <StudentFigures
                  student={child}
                  query={`?child=${child.id}`}
                  className="flex-1"
                />
              </article>
            ))}
          </>
        )}
      </section>

      <div className="grid items-start gap-8 lg:grid-cols-[3fr_2fr] lg:gap-6">
        <div className="flex min-w-0 flex-col gap-8">
          <Suspense fallback={<Skeleton className="h-56 rounded-2xl" />}>
            <LatestAnnouncements
              profile={profile}
              href="/me/announcements"
              take={3}
            />
          </Suspense>
          <Suspense fallback={<Skeleton className="h-56 rounded-2xl" />}>
            <LatestNotifications profile={profile} />
          </Suspense>
        </div>
        <SchoolLinks />
      </div>
    </div>
  );
}

async function LatestNotifications({ profile }: { profile: SessionProfile }) {
  const [t, format, items] = await Promise.all([
    getTranslations("dashboard.home"),
    getFormatter(),
    getInbox(profile, 4),
  ]);
  return (
    <section className="flex flex-col gap-4">
      <SectionTitle
        title={t("latestTitle")}
        href="/me/notifications"
        link={items.length > 0 ? t("latestLink") : null}
      />
      {items.length === 0 ? (
        <PortalEmpty message={t("latestEmpty")} />
      ) : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
          {items.map((n) => (
            <li key={n.id}>
              <Link
                href="/me/notifications"
                className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-brand-soft sm:px-5"
              >
                <span
                  aria-hidden
                  className={cn(
                    "mt-1.5 size-2 shrink-0 rounded-full",
                    n.readAt ? "bg-border" : "bg-primary"
                  )}
                />
                <span className="min-w-0 flex-1">
                  <span
                    className={cn("block text-sm", !n.readAt && "font-bold")}
                  >
                    {n.subject}
                    {!n.readAt && <span className="sr-only"> ({t("new")})</span>}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {format.dateTime(n.createdAt, {
                      dateStyle: "medium",
                      timeStyle: "short",
                      timeZone: "Africa/Douala",
                    })}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

async function SchoolLinks() {
  const t = await getTranslations();
  const Announcements = navIcon("announcements");
  const links = [
    {
      href: "/me/announcements",
      Icon: Announcements,
      title: t("nav.schoolAnnouncements"),
      text: t("nav.desc.schoolAnnouncements"),
    },
    {
      href: "/account",
      Icon: BellRing,
      title: t("dashboard.home.alerts"),
      text: t("dashboard.home.alertsText"),
    },
  ];
  return (
    <section className="flex flex-col gap-4">
      <SectionTitle title={t("dashboard.home.schoolTitle")} />
      <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
        {links.map(({ href, Icon, title, text }) => (
          <li key={href}>
            <Link
              href={href}
              className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-brand-soft sm:px-5"
            >
              <LinkPending>
                <Icon aria-hidden className="size-5 shrink-0 text-brand-ink" />
              </LinkPending>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold">{title}</span>
                <span className="block text-xs text-muted-foreground">
                  {text}
                </span>
              </span>
              <ChevronRight
                aria-hidden
                className="size-4 shrink-0 text-muted-foreground"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
