import { getTranslations } from "next-intl/server";
import {
  BellRing,
  ChevronRight,
  KeyRound,
  Languages,
  type LucideIcon,
  Mail,
  PenLine,
  Phone,
  School,
  ShieldCheck,
  Stamp,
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
import { LANGUAGE_NAMES, toLocale } from "@/i18n/routing";
import { mayHaveSecondFactor } from "@/lib/auth/second-factor";
import { ADMIN_ROLES, requireAccount } from "@/lib/auth/session";
import { chipTone } from "@/lib/chip-tone";
import { getChildren, getOwnIdentityPhoto, getPortalGuardian } from "@/lib/portal";
import { getPhotoUrl } from "@/lib/profile-photo";
import { prisma } from "@/lib/prisma";
import { canReceiveSeal, canSign } from "@/lib/seal-rules";
import { getUserMarks, pngUrl } from "@/lib/signatures";
import { getOwnName } from "@/lib/user-name";
import { cn } from "@/lib/utils";
import { ChangePasswordForm } from "./change-password-form";
import { DisplayNameForm } from "./display-name-form";
import { OwnSignature } from "./own-signature";
import { PhotoEditor } from "./photo-editor";
import { SecondFactor } from "./second-factor";
import { PushToggle } from "./push-toggle";

export default async function AccountPage() {
  const profile = await requireAccount();
  const t = await getTranslations();

  const isParent = profile.role === "parent";
  const signs = canSign(profile.role);
  const [own, guardian, children, photoUrl, identityPhoto, marks, sealGrants, factor, recoveryLeft] = await Promise.all([
    getOwnName(profile),
    getPortalGuardian(profile),
    getChildren(profile),
    getPhotoUrl(profile.id),
    getOwnIdentityPhoto(profile),
    signs ? getUserMarks([profile.id]) : null,
    canReceiveSeal(profile.role)
      ? prisma.sealGrant.count({ where: { userId: profile.id } })
      : 0,
    prisma.secondFactor.findUnique({
      where: { userId: profile.id },
      select: { enabledAt: true },
    }),
    prisma.recoveryCode.count({ where: { userId: profile.id } }),
  ]);
  const mine = marks?.get(profile.id);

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
      value: LANGUAGE_NAMES[toLocale(profile.preferredLocale)],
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
            initials={own.initials}
          />
          <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:pt-4">
            <h1 className="min-w-0 text-2xl font-bold tracking-tight break-words sm:text-3xl">
              {own.name}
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
            <CardContent className="flex flex-col gap-6">
              {own.editable && (
                <DisplayNameForm
                  value={own.displayName}
                  fallback={own.displayName ? "" : own.name}
                />
              )}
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
                        <bdi>{value}</bdi>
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
          {signs && (
            <Card id="signature" className="scroll-mt-24">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <PenLine className="size-4 text-primary" />
                  {t("signatures.mySignature")}
                </CardTitle>
                <CardDescription>{t("signatures.myText")}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                {sealGrants > 0 && (
                  <p className="flex items-start gap-2 rounded-xl bg-brand-soft p-3 text-sm text-brand-ink">
                    <Stamp aria-hidden className="mt-0.5 size-4 shrink-0" />
                    {t(
                      profile.role === "enseignant"
                        ? "signatures.haveSealTeacher"
                        : "signatures.haveSeal"
                    )}
                  </p>
                )}
                <OwnSignature
                  images={{
                    signature: pngUrl(mine?.signature),
                    seal: pngUrl(mine?.seal),
                  }}
                />
                {ADMIN_ROLES.includes(profile.role) && (
                  <Link
                    href="/settings/establishment#stamps"
                    className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {t("signatures.schoolLink")}
                  </Link>
                )}
              </CardContent>
            </Card>
          )}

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

          {mayHaveSecondFactor(profile.role) && (
            <Card id="second-step" className="scroll-mt-24">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck className="size-4 text-primary" />
                  {t("secondStep.title")}
                </CardTitle>
                <CardDescription>{t("secondStep.text")}</CardDescription>
              </CardHeader>
              <CardContent>
                <SecondFactor on={!!factor?.enabledAt} left={recoveryLeft} />
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
