import type { CSSProperties } from "react";
import Image from "next/image";
import { getTranslations, setRequestLocale } from "next-intl/server";
import {
  ArrowRight,
  BookOpen,
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  ClipboardList,
  GraduationCap,
  IdCard,
  Languages,
  LayoutDashboard,
  Mail,
  MapPin,
  Megaphone,
  MessagesSquare,
  Moon,
  Phone,
  ShieldCheck,
  Smartphone,
  Users,
  Wallet,
} from "lucide-react";
import { AppClip } from "@/components/app-clip";
import { BrandMark, SchoolCrest } from "@/components/brand-mark";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { Reveal } from "@/components/play-when-seen";
import { SchoolEvening, SchoolLandscape } from "@/components/school-scene";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { LANGUAGE_NAMES, routing } from "@/i18n/routing";
import { chipTone } from "@/lib/chip-tone";
import { UserRole } from "@/lib/generated/prisma/enums";
import { PHONE_BUTTON } from "@/lib/phone-button";
import { guidePicture } from "@/lib/guide";
import { getPublicContact, type PublicContact } from "@/lib/public-contact";
import { getPublicStudentCount } from "@/lib/public-student-count";
import { SCHOOL } from "@/lib/school";
import { cn } from "@/lib/utils";
import { PhoneHero } from "./phone-hero";
import { PhoneNav } from "./phone-nav";

const SECTIONS = ["features", "spaces", "guide", "faq", "contact"] as const;

const FEATURES = [
  { key: "cards", icon: IdCard },
  { key: "grades", icon: ClipboardList },
  { key: "timetable", icon: CalendarDays },
  { key: "attendance", icon: ShieldCheck },
  { key: "fees", icon: Wallet },
  { key: "announcements", icon: Megaphone },
  { key: "messages", icon: MessagesSquare },
] as const;

const SPACES = [
  { key: "student", icon: GraduationCap },
  { key: "parent", icon: Users },
  { key: "teacher", icon: BookOpen },
  { key: "admin", icon: Building2 },
] as const;

const POINTS = ["p1", "p2", "p3", "p4", "p5", "p6"] as const;
const QUESTIONS = ["account", "children", "phone", "language"] as const;
/** Counted from the app itself, so the figures follow it. */
const FACTS = [
  { key: "spaces", icon: LayoutDashboard, value: SPACES.length },
  { key: "roles", icon: Users, value: Object.keys(UserRole).length },
] as const;

/** On phones a list of cards becomes one card, split by thin lines. */
const PHONE_LIST =
  "max-md:gap-0 max-md:overflow-hidden max-md:rounded-3xl max-md:bg-card";
const PHONE_ROW =
  "max-md:rounded-none max-md:border-x-0 max-md:border-b-0 max-md:shadow-none max-md:first:border-t-0";

function SectionHeading({
  eyebrow,
  title,
  text,
}: {
  eyebrow: string;
  title: string;
  text?: string;
}) {
  return (
    <Reveal className="mx-auto max-w-2xl text-center max-md:text-start">
      <p className="eyebrow max-md:hidden">{eyebrow}</p>
      <h2 className="mt-3 text-[1.9rem] font-bold leading-tight tracking-[-0.03em] text-balance max-md:mt-0 max-md:text-2xl md:text-[2.5rem]">
        {title}
      </h2>
      {text && (
        <p className="mt-4 leading-relaxed text-muted-foreground max-md:mt-2">
          {text}
        </p>
      )}
    </Reveal>
  );
}

/** Counts up to the value; read out as it is. */
function CountUp({ value, locale }: { value: number; locale: string }) {
  // The animated counter cannot group digits: a large number shows at once.
  if (value >= 1000) return value.toLocaleString(locale);
  return (
    <>
      <span className="sr-only">{value}</span>
      <span
        aria-hidden
        className="scene-count"
        style={{ "--to": value } as CSSProperties}
      />
    </>
  );
}

/** Each language in its own words; choosing one shows the page in it. */
function LanguageLinks({
  locale,
  className,
}: {
  locale: string;
  className?: string;
}) {
  return (
    <ul translate="no" className={cn("grid grid-cols-3 gap-2", className)}>
      {routing.locales.map((l) => (
        <li key={l}>
          <Link
            href="/"
            locale={l}
            lang={l}
            hrefLang={l}
            aria-current={l === locale || undefined}
            className={cn(
              "flex h-11 items-center justify-center rounded-full border px-3 text-sm font-medium transition-colors md:h-10 md:px-4",
              l === locale
                ? "border-brand-ink bg-brand-soft font-semibold text-brand-ink"
                : "bg-card text-foreground hover:border-brand-ink hover:text-brand-ink"
            )}
          >
            {LANGUAGE_NAMES[l]}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Decorative mock of the student dashboard; the figures are illustrative. */
async function AppPreview() {
  const t = await getTranslations("landing.preview");
  const tApp = await getTranslations("app");
  const menu = [
    { key: "dashboard", icon: LayoutDashboard },
    { key: "grades", icon: ClipboardList },
    { key: "timetable", icon: CalendarDays },
    { key: "attendance", icon: ShieldCheck },
    { key: "messages", icon: MessagesSquare },
  ] as const;
  const lessons = [
    { time: "08:00", key: "maths", tone: "border-primary bg-brand-soft" },
    { time: "10:00", key: "french", tone: "border-(--mint) bg-(--mint-soft)" },
    { time: "13:00", key: "english", tone: "border-(--aqua) bg-(--aqua-soft)" },
  ] as const;
  const tiles = [
    { key: "average", value: t("averageValue") },
    { key: "absences", value: "1" },
    { key: "messages", value: "3" },
  ] as const;

  return (
    <div aria-hidden className="relative select-none">
      <div className="absolute -inset-6 rounded-[2.25rem] bg-gradient-to-br from-[#a978fa]/25 via-[#2dd4bf]/15 to-[#22d3ee]/25 blur-2xl" />
      <div className="relative overflow-hidden rounded-[1.6rem] border bg-card shadow-xl">
        <div className="h-1.5 bg-grad-tri" />
        <div className="flex">
          <div className="hidden w-40 shrink-0 border-e p-3 sm:block">
            <div className="mb-4 flex items-center gap-2">
              <BrandMark className="h-6 rounded-md p-0.5" />
              <span className="min-w-0 truncate text-[10px] font-bold tracking-tight">{tApp("name")}</span>
            </div>
            {menu.map(({ key, icon: Icon }, i) => (
              <div
                key={key}
                className={cn(
                  "mb-1 flex items-center gap-2 rounded-xl px-2 py-1.5 text-[0.65rem] font-medium",
                  i === 0
                    ? "bg-grad-nav text-white dark:text-[#140f22]"
                    : "text-muted-foreground"
                )}
              >
                <span
                  className={cn(
                    "grid size-5 shrink-0 place-items-center rounded-md",
                    i === 0 ? "bg-white/25" : chipTone(i)
                  )}
                >
                  <Icon className="size-3" />
                </span>
                {t(`menu.${key}`)}
              </div>
            ))}
          </div>
          <div className="min-w-0 flex-1 bg-background/60 p-4 sm:p-5">
            <p className="eyebrow text-[0.65rem]">{t("space")}</p>
            <p className="mt-1 text-lg font-bold">{t("hello")}</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {tiles.map(({ key, value }, i) => (
                <div key={key} className="rounded-2xl border bg-card p-2.5">
                  <span
                    className={cn("mb-1.5 block size-5 rounded-lg", chipTone(i))}
                  />
                  <p className="truncate text-[0.6rem] text-muted-foreground">
                    {t(`tiles.${key}`)}
                  </p>
                  <p className="text-base font-bold">{value}</p>
                </div>
              ))}
            </div>
            <div className="mt-3 rounded-2xl border bg-card p-3">
              <p className="text-[0.7rem] font-bold">{t("today")}</p>
              {lessons.map(({ time, key, tone }) => (
                <div key={key} className="mt-2 flex items-center gap-2">
                  <span className="w-9 text-[0.6rem] font-semibold text-muted-foreground">
                    {time}
                  </span>
                  <span
                    className={cn(
                      "flex-1 rounded-lg border-s-[3px] px-2 py-1 text-[0.65rem] font-semibold",
                      tone
                    )}
                  >
                    {t(`lessons.${key}`)}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-3 rounded-2xl border bg-card p-3">
              <p className="text-[0.65rem] font-bold">{t("progress")}</p>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                <span className="preview-bar block h-full w-[72%] rounded-full bg-grad-brand [animation-delay:1.2s]" />
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="preview-pop absolute -top-7 end-6 hidden [animation-delay:2.6s] items-center gap-2.5 rounded-2xl border bg-card p-3 shadow-lg sm:flex">
        <span className="chip-lavender grid size-9 place-items-center rounded-xl">
          <ClipboardList className="size-4" />
        </span>
        <span className="text-[0.7rem] font-bold">{t("toastGrade")}</span>
      </div>
      <div className="preview-pop absolute -bottom-7 start-8 hidden [animation-delay:2s] items-center gap-2.5 rounded-2xl border bg-card p-3 shadow-lg sm:flex">
        <span className="chip-mint grid size-9 place-items-center rounded-xl">
          <Check className="size-4" />
        </span>
        <span className="text-[0.7rem] font-bold">{t("toastAttendance")}</span>
      </div>
    </div>
  );
}

async function ContactSection({ contact }: { contact: PublicContact }) {
  const t = await getTranslations("landing");
  const tApp = await getTranslations("app");
  const linkClass =
    "w-fit break-words underline-offset-4 hover:text-brand-ink hover:underline max-md:py-1";
  const cards = [
    contact.phones.length > 0 && {
      key: "phone",
      icon: Phone,
      content: contact.phones.map((phone) => (
        <a
          key={phone}
          href={`tel:${phone.replace(/[^+\d]/g, "")}`}
          className={linkClass}
        >
          <bdi dir="ltr">{phone}</bdi>
        </a>
      )),
    },
    contact.email && {
      key: "email",
      icon: Mail,
      content: (
        <a
          href={`mailto:${contact.email}`}
          className={cn(linkClass, "break-all")}
        >
          {contact.email}
        </a>
      ),
    },
    {
      key: "address",
      icon: MapPin,
      content: (
        <>
          <span className="whitespace-pre-line">{contact.address}</span>
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${tApp("tagline")}, ${SCHOOL.city}`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(linkClass, "text-sm text-brand-ink")}
          >
            {t("contact.map")}
          </a>
        </>
      ),
    },
  ].filter((card) => !!card);

  return (
    <section
      id="contact"
      className="scroll-mt-16 border-y bg-card/60 py-20 max-md:scroll-mt-0 max-md:border-0 max-md:bg-transparent max-md:pb-0 max-md:pt-12 lg:py-28"
    >
      <div className="mx-auto max-w-5xl px-5 sm:px-8">
        <SectionHeading
          eyebrow={t("nav.contact")}
          title={t("contact.title")}
          text={t("contact.text")}
        />
        <ul
          className={cn(
            "mt-14 flex flex-wrap justify-center gap-4 max-md:mt-5",
            PHONE_LIST
          )}
        >
          {cards.map(({ key, icon: Icon, content }, i) => (
            <Reveal
              as="li"
              key={key}
              delay={i * 0.12}
              className={cn(
                "flex w-full gap-4 rounded-2xl border bg-card p-5 shadow-sm max-md:p-4 md:w-auto md:min-w-72 md:max-w-sm md:flex-1",
                PHONE_ROW
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "grid size-11 shrink-0 place-items-center rounded-2xl max-md:text-foreground!",
                  chipTone(i),
                  key === "address"
                    ? "scene-drop"
                    : key === "phone"
                      ? "scene-ring"
                      : "scene-draw"
                )}
              >
                <Icon className="size-5" />
              </span>
              <div className="flex min-w-0 flex-col gap-1 font-semibold">
                <h3 className="text-sm font-medium text-muted-foreground">
                  {t(`contact.${key}`)}
                </h3>
                {content}
              </div>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Public home page. Signed-in users are sent to /dashboard by `proxy.ts`. */
// Also retries after a build or a visit that could not reach the database.
export const revalidate = 300;

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("landing");
  const tApp = await getTranslations("app");
  const tAuth = await getTranslations("auth");
  const [contact, students] = await Promise.all([
    getPublicContact(),
    getPublicStudentCount(),
  ]);
  const facts = [
    ...(students
      ? [{ key: "students", icon: GraduationCap, value: students } as const]
      : []),
    ...FACTS,
  ];

  return (
    <div className="min-h-svh bg-background max-md:pb-20">
      <a
        href="#content"
        className="sr-only z-70 rounded-lg bg-card px-3 py-2 focus:not-sr-only focus:fixed focus:start-3 focus:top-3"
      >
        {t("skip")}
      </a>
      <div aria-hidden className="fixed inset-x-0 top-0 z-60 h-1 bg-grad-tri max-md:hidden" />

      <header className="glass sticky top-0 z-50 max-md:hidden">
        <div className="mx-auto flex h-[4.5rem] max-w-7xl items-center gap-2 px-4 pt-1 sm:gap-4 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark className="h-10 sm:h-13" />
            <span className="text-base font-bold tracking-[-0.03em] sm:text-xl">
              {tApp("name")}
            </span>
          </Link>
          <nav
            aria-label={t("navLabel")}
            className="hidden items-center lg:flex xl:ms-6 xl:gap-1"
          >
            {SECTIONS.map((id) => (
              <a
                key={id}
                href={`#${id}`}
                className="whitespace-nowrap rounded-full px-3 py-2 text-sm font-medium text-muted-foreground transition-colors xl:px-4 hover:bg-brand-soft hover:text-brand-ink"
              >
                {t(`nav.${id}`)}
              </a>
            ))}
          </nav>
          <div className="ms-auto flex items-center gap-2">
            <ThemeToggle />
            <LocaleSwitcher />
            <Button asChild className="hidden sm:inline-flex">
              <Link href="/login">
                {tAuth("login.submit")}
                <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main id="content">
        <PhoneHero />
        <section className="bg-landing relative overflow-hidden max-md:hidden">
          <div aria-hidden className="bg-landing-grid absolute inset-0" />
          <div className="relative mx-auto grid max-w-7xl items-center gap-16 px-5 pb-10 pt-12 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:pb-3">
            <div className="animate-in-up">
              <h1 className="text-[2.5rem] font-bold leading-[1.05] tracking-[-0.035em] text-balance sm:text-[3.5rem]">
                {t("hero.title")}{" "}
                <span className="bg-grad-tri bg-clip-text text-transparent">
                  {t("hero.highlight")}
                </span>
              </h1>
              <p className="mt-6 max-w-xl leading-relaxed text-muted-foreground sm:text-lg">
                {t("hero.text")}
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <Button asChild size="lg" className="h-12">
                  <Link href="/login">
                    {t("hero.cta")}
                    <ArrowRight />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="h-12">
                  <a href="#features">{t("hero.secondary")}</a>
                </Button>
              </div>
              <ul className="mt-9 flex flex-wrap gap-x-6 gap-y-3 text-sm font-medium text-muted-foreground [&_svg]:size-4 [&_svg]:text-(--mint)">
                <li className="flex items-center gap-2">
                  <ShieldCheck aria-hidden />
                  {t("hero.secure")}
                </li>
                <li className="flex items-center gap-2">
                  <Smartphone aria-hidden />
                  {t("hero.mobile")}
                </li>
                <li className="flex items-center gap-2">
                  <Moon aria-hidden />
                  {t("hero.dark")}
                </li>
              </ul>
            </div>
            <AppPreview />
          </div>
          <SchoolLandscape />
        </section>

        <section aria-label={t("facts.label")} className="px-5 pt-6 md:hidden">
          <dl className="grid grid-cols-2 gap-3">
            {facts.map(({ key, icon: Icon, value }, i) => (
              <Reveal
                key={key}
                delay={i * 0.12}
                className={cn(
                  "relative flex flex-col-reverse justify-end gap-1 rounded-3xl p-4",
                  // An odd one out fills its row.
                  i === 0 && facts.length % 2 === 1 && "col-span-2",
                  chipTone(i)
                )}
              >
                <dt className="text-sm font-medium text-foreground">
                  {t(`facts.${key}`)}
                </dt>
                <dd className="text-4xl font-bold tracking-tight text-foreground">
                  <CountUp value={value} locale={locale} />
                  <Icon
                    aria-hidden
                    className="absolute end-4 top-4 size-6"
                  />
                </dd>
              </Reveal>
            ))}
            <Reveal
              delay={facts.length * 0.12}
              className={cn(
                "relative col-span-2 flex flex-col rounded-3xl p-4",
                chipTone(facts.length)
              )}
            >
              <dt className="order-2 mt-1 text-sm font-medium text-foreground">
                {t("facts.languages")}
              </dt>
              <dd className="order-1 text-4xl font-bold tracking-tight text-foreground">
                <CountUp value={routing.locales.length} locale={locale} />
                <Languages aria-hidden className="absolute end-4 top-4 size-6" />
              </dd>
              <dd className="order-3 mt-4">
                <LanguageLinks locale={locale} />
              </dd>
            </Reveal>
          </dl>
        </section>
        <section
          aria-label={t("facts.label")}
          className="border-y bg-card max-md:hidden"
        >
          <dl className="mx-auto flex max-w-7xl flex-wrap items-center justify-around gap-x-6 gap-y-8 px-5 py-10 text-center sm:px-8">
            {facts.map(({ key, value }, i) => (
              <Reveal
                key={key}
                delay={i * 0.12}
                className="flex flex-col-reverse gap-2"
              >
                <dt className="text-sm font-medium text-muted-foreground">
                  {t(`facts.${key}`)}
                </dt>
                <dd className="mx-auto w-fit bg-grad-brand bg-clip-text text-4xl font-bold tracking-tight text-transparent sm:text-5xl">
                  <CountUp value={value} locale={locale} />
                </dd>
              </Reveal>
            ))}
            <Reveal
              delay={facts.length * 0.12}
              className="grid grid-cols-[auto_auto] items-center justify-center gap-x-8 gap-y-2 max-lg:w-full max-lg:border-t max-lg:pt-8 lg:border-s lg:ps-10"
            >
              <dt className="col-start-1 row-start-2 self-start text-sm font-medium text-muted-foreground">
                {t("facts.languages")}
              </dt>
              <dd className="col-start-1 row-start-1 mx-auto w-fit self-end bg-grad-brand bg-clip-text text-4xl font-bold tracking-tight text-transparent sm:text-5xl">
                <CountUp value={routing.locales.length} locale={locale} />
              </dd>
              <dd className="col-start-2 row-span-2 row-start-1">
                <LanguageLinks locale={locale} />
              </dd>
            </Reveal>
          </dl>
        </section>

        <section
          id="video"
          className="mx-auto max-w-5xl px-5 pt-20 max-md:pt-12 sm:px-8 lg:pt-28"
        >
          <SectionHeading
            eyebrow={tApp("name")}
            title={t("video.title")}
            text={t("video.text")}
          />
          <Reveal className="mt-12 max-md:mt-5">
            <AppClip
              src="/video/lymankong.mp4"
              poster="/video/lymankong.jpg"
              label={t("video.label")}
            />
            <p className="mt-3 text-center text-xs text-muted-foreground">
              {t("video.note")}
            </p>
          </Reveal>
        </section>

        <section
          id="features"
          className="mx-auto max-w-7xl scroll-mt-16 px-5 py-20 max-md:scroll-mt-0 max-md:pb-0 max-md:pt-12 sm:px-8 lg:py-28"
        >
          <SectionHeading
            eyebrow={t("nav.features")}
            title={t("features.title")}
            text={t("features.text")}
          />
          <ul
            className={cn(
              "mt-14 grid gap-4 max-md:mt-5 md:grid-cols-2 lg:grid-cols-3",
              PHONE_LIST
            )}
          >
            {FEATURES.map(({ key, icon: Icon }, i) => (
              <Reveal
                as="li"
                key={key}
                delay={(i % 3) * 0.1}
                className={cn(
                  "flex gap-4 rounded-2xl border bg-card p-5 shadow-sm max-md:p-4",
                  // The first one fills a row, so the other six stay in even rows.
                  i === 0 && "md:col-span-full md:items-center md:bg-brand-soft md:p-6 md:[&>span]:bg-card",
                  PHONE_ROW
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "scene-draw grid size-11 shrink-0 place-items-center rounded-2xl max-md:text-foreground!",
                    chipTone(i)
                  )}
                >
                  <Icon className="size-5" />
                </span>
                <div>
                  <h3 className="font-bold">{t(`features.${key}.title`)}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground max-md:mt-0.5 max-md:leading-snug">
                    {t(`features.${key}.text`)}
                  </p>
                </div>
              </Reveal>
            ))}
          </ul>
        </section>

        <section
          id="spaces"
          className="scroll-mt-16 border-y bg-card/60 py-20 max-md:scroll-mt-0 max-md:border-0 max-md:bg-transparent max-md:pb-0 max-md:pt-12 lg:py-28"
        >
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <SectionHeading
              eyebrow={t("nav.spaces")}
              title={t("spaces.title")}
              text={t("spaces.text")}
            />
            {/* Phones: cards to swipe through, the next one peeking in. */}
            <div className="mt-14 grid gap-5 max-md:-mx-5 max-md:mt-5 max-md:flex max-md:snap-x max-md:snap-mandatory max-md:scroll-px-5 max-md:gap-3 max-md:overflow-x-auto max-md:px-5 max-md:[scrollbar-width:none] sm:max-md:-mx-8 sm:max-md:scroll-px-8 sm:max-md:px-8 md:grid-cols-2 xl:grid-cols-4">
              {SPACES.map(({ key, icon: Icon }, i) => (
                <Reveal
                  as="article"
                  key={key}
                  delay={i * 0.12}
                  className="overflow-hidden rounded-2xl border bg-card shadow-sm max-md:w-[78%] max-md:max-w-72 max-md:shrink-0 max-md:snap-start max-md:rounded-3xl max-md:border-0 max-md:shadow-none"
                >
                  <header
                    className={cn(
                      "flex items-center gap-3 p-5 max-md:p-4 max-md:text-foreground!",
                      chipTone(i)
                    )}
                  >
                    <span
                      aria-hidden
                      className="scene-draw grid size-11 shrink-0 place-items-center rounded-full bg-card"
                    >
                      <Icon className="size-5" />
                    </span>
                    <div className="text-foreground">
                      <h3 className="text-lg font-bold">
                        {t(`spaces.${key}.title`)}
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        {t(`spaces.${key}.text`)}
                      </p>
                    </div>
                  </header>
                  <ul className="flex flex-col gap-3 p-5 max-md:p-4">
                    {POINTS.map((point, n) => (
                      <li key={point} className="flex items-start gap-2.5 text-sm">
                        <span
                          aria-hidden
                          style={
                            {
                              "--tick": `${0.5 + i * 0.12 + n * 0.16}s`,
                            } as CSSProperties
                          }
                          className={cn(
                            "scene-tick grid size-5 shrink-0 place-items-center rounded-full max-md:text-foreground!",
                            chipTone(i)
                          )}
                        >
                          <Check className="size-3" />
                        </span>
                        {t(`spaces.${key}.${point}`)}
                      </li>
                    ))}
                  </ul>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <section
          id="guide"
          className="mx-auto max-w-7xl scroll-mt-16 px-5 pt-20 max-md:scroll-mt-0 max-md:pt-12 sm:px-8 lg:pt-28"
        >
          <Reveal className="grid items-center gap-8 rounded-[2rem] bg-brand-soft p-10 max-md:gap-5 max-md:rounded-3xl max-md:p-4 md:grid-cols-2 lg:gap-14 lg:p-14">
            <Image
              src={guidePicture(locale, 1)}
              alt=""
              width={1200}
              height={675}
              unoptimized
              className="h-auto w-full rounded-2xl shadow-lg"
            />
            <div className="max-md:px-1 max-md:pb-1">
              <h2 className="text-[1.9rem] font-bold leading-tight tracking-[-0.03em] text-balance max-md:text-2xl">
                {t("guide.title")}
              </h2>
              <p className="mt-3 leading-relaxed text-muted-foreground max-md:mt-2">
                {t("guide.text")}
              </p>
              <Button
                asChild
                size="lg"
                className={cn(PHONE_BUTTON, "mt-6 max-md:mt-5 max-md:w-full md:h-12")}
              >
                <Link href="/guide">
                  <BookOpen />
                  {t("guide.cta")}
                </Link>
              </Button>
            </div>
          </Reveal>
        </section>

        <section
          id="faq"
          className="mx-auto max-w-3xl scroll-mt-16 px-5 py-20 max-md:scroll-mt-0 max-md:pb-0 max-md:pt-12 sm:px-8 lg:py-28"
        >
          <SectionHeading eyebrow={t("nav.faq")} title={t("faq.title")} />
          <div
            className={cn("mt-12 flex flex-col gap-3 max-md:mt-5", PHONE_LIST)}
          >
            {QUESTIONS.map((key, i) => (
              <Reveal
                as="details"
                key={key}
                delay={i * 0.06}
                className={cn(
                  "unfold group rounded-2xl border bg-card shadow-sm",
                  PHONE_ROW
                )}
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-2xl p-5 font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 max-md:p-4 max-md:focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
                  {t(`faq.${key}.q`)}
                  <ChevronDown
                    aria-hidden
                    className="size-5 shrink-0 text-primary transition-transform group-open:rotate-180"
                  />
                </summary>
                <p className="px-5 pb-5 text-sm leading-relaxed text-muted-foreground max-md:px-4 max-md:pb-4">
                  {t(`faq.${key}.a`)}
                </p>
              </Reveal>
            ))}
          </div>
        </section>

        <ContactSection contact={contact} />

        <section
          className="mx-auto max-w-7xl px-5 pb-20 pt-20 max-md:hidden sm:px-8 lg:pb-28 lg:pt-28"
        >
          <div className="relative overflow-hidden rounded-[2rem] bg-hero px-12 pb-36 pt-20 text-center text-white">
            <div aria-hidden className="absolute inset-0">
              <span className="blob -end-16 -top-20 size-64 bg-white/10" />
            </div>
            <SchoolEvening />
            <div className="relative mx-auto flex max-w-2xl flex-col items-center gap-5">
              <h2 className="text-[1.9rem] font-bold leading-tight tracking-[-0.03em] text-balance sm:text-[2.6rem]">
                {t("cta.title")}
              </h2>
              <p className="text-white/80">{t("cta.text")}</p>
              <Button
                asChild
                size="lg"
                variant="secondary"
                className="mt-2 h-12 bg-white text-[#6d3fd1] hover:bg-white/90"
              >
                <Link href="/login">
                  {tAuth("login.submit")}
                  <ArrowRight />
                </Link>
              </Button>
            </div>
          </div>
        </section>
        <section className="px-5 pb-10 pt-12 md:hidden">
          <Reveal className="rounded-3xl bg-brand-soft p-5">
            <h2 className="text-balance text-xl font-bold leading-tight tracking-[-0.02em]">
              {t("cta.title")}
            </h2>
            <p className="mt-2 text-sm">{t("cta.text")}</p>
            <Button asChild className={cn(PHONE_BUTTON, "mt-5 w-full")}>
              <Link href="/login">{tAuth("login.submit")}</Link>
            </Button>
          </Reveal>
        </section>
      </main>

      <footer className="border-t bg-card max-md:border-0 max-md:bg-transparent">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-4 px-5 py-8 text-sm text-muted-foreground max-md:gap-2 max-md:pt-0 md:flex-row md:px-8">
          <div className="flex items-center gap-2.5 max-md:flex-col max-md:text-center">
            <SchoolCrest width={144} />
            <div className="leading-tight">
              <p className="font-bold text-foreground">{tApp("name")}</p>
              <p className="text-xs max-md:mt-1 max-md:text-sm">
                {tApp("tagline")}, {SCHOOL.city}
              </p>
            </div>
          </div>
          <p className="flex items-center gap-2 md:ms-auto">
            <Languages aria-hidden className="size-4" />
            {t("footer.bilingual")}
          </p>
        </div>
        <p className="mx-auto max-w-7xl px-5 pb-8 text-center text-xs leading-relaxed text-balance text-muted-foreground md:border-t md:px-8 md:py-5">
          {tApp("copyright", { year: String(new Date().getFullYear()) })}
        </p>
      </footer>
      <PhoneNav />
    </div>
  );
}
