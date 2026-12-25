import { getTranslations } from "next-intl/server";
import {
  BellRing,
  ChevronRight,
  KeyRound,
  Languages,
  type LucideIcon,
  Mail,
  Phone,
  School,
} from "lucide-react";
import { ChildAvatar } from "@/components/child-links";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { requireSession } from "@/lib/auth/session";
import { chipTone } from "@/lib/chip-tone";
import { getChildren, getOwnIdentityPhoto, getPortalGuardian } from "@/lib/portal";
import { getPhotoUrl } from "@/lib/profile-photo";
import { cn } from "@/lib/utils";
import { ChangePasswordForm } from "./change-password-form";
import { PhotoEditor } from "./photo-editor";
import { PushToggle } from "./push-toggle";

const LANGUAGES: Record<string, string> = { fr: "Français", en: "English" };

function initials(email: string | null): string {
  const local = (email ?? "").split("@")[0] ?? "";
  const parts = local.split(/[.\-_+]/).filter(Boolean);
  const letters =
    parts.length >= 2 ? parts[0][0] + parts[1][0] : local.slice(0, 2) || "?";
  return letters.toUpperCase();
}

export default async function AccountPage() {
  const profile = await requireSession();
  const t = await getTranslations();

  const isParent = profile.role === "parent";
  const [guardian, children, photoUrl, identityPhoto] = await Promise.all([
    getPortalGuardian(profile),
    getChildren(profile),
    getPhotoUrl(profile.id),
    getOwnIdentityPhoto(profile),
  ]);
  const name = guardian && `${guardian.firstName} ${guardian.lastName}`;

  const rows: { icon: LucideIcon; label: string; value: string }[] = [
    { icon: Mail, label: t("account.email"), value: profile.email ?? "—" },
    ...(guardian
      ? [{ icon: Phone, label: t("account.phone"), value: guardian.phone || "—" }]
      : []),
    ...(isParent
      ? []
      : [
          {
            icon: School,
            label: t("account.section"),
            value: profile.sectionScope
              ? t(`sections.${profile.sectionScope}`)
              : "—",
          },
        ]),
    {
      icon: Languages,
      label: t("account.language"),
      value: LANGUAGES[profile.preferredLocale] ?? "—",
    },
  ];

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div className="h-24 bg-hero sm:h-32" />
        <div className="flex flex-col gap-4 px-5 pb-6 sm:flex-row sm:items-end sm:gap-5 sm:px-6">
          <PhotoEditor
            photoUrl={photoUrl}
            fallbackUrl={identityPhoto}
            initials={
              guardian
                ? `${guardian.firstName.charAt(0)}${guardian.lastName.charAt(0)}`.toUpperCase()
                : initials(profile.email)
            }
          />
          <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:pt-4">
            <h1 className="min-w-0 text-2xl font-bold tracking-tight break-words sm:text-3xl">
              {name || t("account.title")}
            </h1>
            <Badge className="px-3 py-1">{t(`roles.${profile.role}`)}</Badge>
          </div>
        </div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>
                {t(isParent ? "account.parentTitle" : "account.profileTitle")}
              </CardTitle>
              <CardDescription>
                {t(
                  isParent ? "account.parentSubtitle" : "account.profileSubtitle"
                )}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="flex flex-col divide-y">
                {rows.map(({ icon: Icon, label, value }, i) => (
                  <div
                    key={label}
                    className="flex items-center gap-4 py-3.5 first:pt-0 last:pb-0"
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "grid size-10 shrink-0 place-items-center rounded-xl",
                        chipTone(i)
                      )}
                    >
                      <Icon className="size-5" />
                    </span>
                    <div className="min-w-0">
                      <dt className="text-xs text-muted-foreground">{label}</dt>
                      <dd className="mt-0.5 text-sm font-semibold break-words">
                        {value}
                      </dd>
                    </div>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>

          {isParent && (
            <Card>
              <CardHeader>
                <CardTitle>{t("account.children")}</CardTitle>
              </CardHeader>
              <CardContent>
                {children.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t("portal.children.none")}
                  </p>
                ) : (
                  <ul className="-mx-3 -my-2 flex flex-col">
                    {children.map((child, i) => (
                      <li key={child.id}>
                        <Link
                          href={`/me/children#${child.id}`}
                          className="group flex items-center gap-4 rounded-xl px-3 py-2.5 transition-colors outline-none hover:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-ring/50"
                        >
                          <ChildAvatar child={child} tone={i} />
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold">
                              {child.lastName} {child.firstName}
                            </span>
                            <span className="block text-sm text-muted-foreground">
                              {child.class?.name ??
                                t("portal.children.notEnrolled")}
                            </span>
                          </span>
                          <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BellRing className="size-4 text-primary" />
                {t("push.title")}
              </CardTitle>
              <CardDescription>{t("push.desc")}</CardDescription>
            </CardHeader>
            <CardContent>
              <PushToggle />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="size-4 text-primary" />
                {t("account.passwordTitle")}
              </CardTitle>
              <CardDescription>{t("account.passwordSubtitle")}</CardDescription>
            </CardHeader>
            <CardContent>
              <ChangePasswordForm />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
