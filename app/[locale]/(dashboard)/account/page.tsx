import { getTranslations } from "next-intl/server";
import { KeyRound, BellRing } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireSession } from "@/lib/auth/session";
import { ChangePasswordForm } from "./change-password-form";
import { PushToggle } from "./push-toggle";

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

  const rows: { label: string; value: React.ReactNode }[] = [
    { label: t("account.email"), value: profile.email ?? "—" },
    {
      label: t("account.role"),
      value: <Badge variant="secondary">{t(`roles.${profile.role}`)}</Badge>,
    },
    {
      label: t("account.section"),
      value: profile.sectionScope
        ? t(`sections.${profile.sectionScope}`)
        : "—",
    },
    {
      label: t("account.language"),
      value: profile.preferredLocale?.toUpperCase() ?? "—",
    },
  ];

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex items-center gap-4">
        <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-brand-gradient text-lg font-bold text-primary-foreground shadow-md ring-1 ring-white/15">
          {initials(profile.email)}
        </span>
        <div className="min-w-0">
          <h1 className="truncate font-serif text-2xl font-medium tracking-tight">
            {t("account.title")}
          </h1>
          <p className="truncate text-sm text-muted-foreground">
            {profile.email}
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("account.profileTitle")}</CardTitle>
          <CardDescription>{t("account.profileSubtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            {rows.map((row) => (
              <div key={row.label} className="flex flex-col gap-1">
                <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {row.label}
                </dt>
                <dd className="text-sm font-medium">{row.value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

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
  );
}
