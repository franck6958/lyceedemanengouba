import { getTranslations } from "next-intl/server";
import { BrandMark } from "@/components/brand-mark";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { SchoolScene } from "@/components/school-scene";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { PHONE_BUTTON } from "@/lib/phone-button";

/** First screen on phones: both ways in sit under the thumb. */
export async function PhoneHero() {
  const t = await getTranslations();
  return (
    <section className="flex min-h-[calc(100svh-5rem-env(safe-area-inset-bottom))] flex-col md:hidden">
      <div className="relative min-h-44 flex-1 overflow-hidden">
        <SchoolScene className="absolute inset-0 size-full dark:brightness-75" />
        <div className="relative flex items-center gap-2 px-4 pt-4">
          <BrandMark className="h-12" />
          <div className="min-w-0 flex-1 leading-tight text-[#22005d]">
            {/* Same colour as the sky: only shows over the mountain. */}
            <div className="w-fit max-w-full rounded-xl bg-[#dccbff]/85 px-1.5 py-1 dark:bg-[#a598bf]/85">
              <p className="truncate font-bold">{t("app.name")}</p>
              <p className="truncate text-sm">{t("app.tagline")}</p>
            </div>
          </div>
          <ThemeToggle />
          <LocaleSwitcher />
        </div>
      </div>
      <div className="px-6 pb-5 pt-6">
        <h1 className="text-balance text-2xl font-bold min-[400px]:text-[1.75rem] leading-tight tracking-[-0.02em]">
          {t("landing.hero.title")} {t("landing.hero.highlight")}
        </h1>
        <p className="mt-2.5 text-muted-foreground">{t("landing.phone.text")}</p>
        <div className="mt-5 flex flex-col gap-3">
          <Button asChild className={PHONE_BUTTON}>
            <Link href="/login">{t("auth.login.submit")}</Link>
          </Button>
          <Button
            asChild
            variant="outline"
            className="h-14 border-muted-foreground bg-transparent text-base"
          >
            <Link href="/login/signup">{t("auth.signup.title")}</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
