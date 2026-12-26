import type { Metadata } from "next";
import Image from "next/image";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { ArrowLeft, ArrowRight, BookOpen, Download, FileText } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { chipTone } from "@/lib/chip-tone";
import { getGuide, guideFile, guidePicture, type GuideLocale } from "@/lib/guide";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "guide" });
  const tApp = await getTranslations({ locale, namespace: "app" });
  return { title: `${t("title")} · ${tApp("name")}`, description: t("text") };
}

/** Public page: the guide to download, in French and in English. */
export default async function GuidePage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, tApp, format] = await Promise.all([
    getTranslations("guide"),
    getTranslations("app"),
    getFormatter(),
  ]);
  const guide = getGuide(locale);
  // The reader's own language comes first.
  const files: GuideLocale[] = locale === "en" ? ["en", "fr"] : ["fr", "en"];

  return (
    <div className="min-h-svh bg-background">
      <div aria-hidden className="fixed inset-x-0 top-0 z-60 h-1 bg-grad-tri" />
      <header className="glass sticky top-0 z-50">
        <div className="mx-auto flex h-[4.5rem] max-w-7xl items-center gap-2 px-4 pt-1 sm:gap-4 sm:px-8">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            <BrandMark className="h-10 sm:h-13" />
            <span className="truncate text-base font-bold tracking-[-0.03em] sm:text-xl">
              {tApp("name")}
            </span>
          </Link>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <ThemeToggle />
            <LocaleSwitcher />
            <Button asChild className="hidden sm:inline-flex">
              <Link href="/login">
                {t("space")}
                <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
        <section className="bg-landing relative overflow-hidden">
          <div aria-hidden className="bg-landing-grid absolute inset-0" />
          <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-5 py-10 sm:px-8 lg:grid-cols-2 lg:gap-14 lg:py-16">
            <div className="min-w-0">
              <Link
                href="/"
                className="inline-flex items-center gap-2 py-1 text-sm font-medium text-muted-foreground hover:text-brand-ink [&_svg]:size-4"
              >
                <ArrowLeft aria-hidden />
                {t("back")}
              </Link>
              <h1 className="mt-4 text-[2rem] font-bold leading-[1.1] tracking-[-0.035em] text-balance sm:text-[2.75rem]">
                {t("title")}
              </h1>
              <p className="mt-4 max-w-xl leading-relaxed text-muted-foreground sm:text-lg">
                {t("text")}
              </p>
              <ul className="mt-8 flex flex-col gap-3">
                {files.map((file, i) => {
                  const { pages, bytes } = getGuide(file);
                  return (
                    <li
                      key={file}
                      lang={file}
                      className="flex flex-col gap-4 rounded-2xl border bg-card p-4 shadow-sm sm:flex-row sm:items-center sm:p-5"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-4">
                        <span
                          aria-hidden
                          className={cn(
                            "grid size-12 shrink-0 place-items-center rounded-2xl text-sm font-bold",
                            chipTone(i)
                          )}
                        >
                          {file.toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <h2 className="font-bold">{t(`files.${file}.title`)}</h2>
                          <p lang={locale} className="text-sm text-muted-foreground">
                            {t("details", {
                              pages,
                              size: format.number(bytes / 1_000_000, {
                                maximumFractionDigits: 0,
                              }),
                            })}
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-2 max-sm:*:flex-1">
                        <Button asChild variant={i === 0 ? "default" : "outline"}>
                          <a
                            href={guideFile(file)}
                            download={t(`files.${file}.name`)}
                            aria-label={t(`files.${file}.download`)}
                          >
                            <Download />
                            {t(`files.${file}.button`)}
                          </a>
                        </Button>
                        <Button asChild variant="ghost">
                          <a
                            href={guideFile(file)}
                            target="_blank"
                            rel="noopener"
                            aria-label={t(`files.${file}.open`)}
                          >
                            <BookOpen />
                            {t(`files.${file}.read`)}
                          </a>
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
            <a
              href={guideFile(locale === "en" ? "en" : "fr")}
              target="_blank"
              rel="noopener"
              className="block overflow-hidden rounded-[1.4rem] border shadow-xl outline-none transition-transform hover:-translate-y-1 focus-visible:ring-[3px] focus-visible:ring-ring/50 motion-reduce:transition-none"
            >
              <Image
                src={guidePicture(locale, 1)}
                alt={t("cover")}
                width={1200}
                height={675}
                preload
                unoptimized
                className="h-auto w-full"
              />
            </a>
          </div>
        </section>

        <section className="border-y bg-card/60 py-14 lg:py-20">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <h2 className="text-2xl font-bold tracking-[-0.03em] sm:text-3xl">
              {t("contents")}
            </h2>
            <p className="mt-2 text-muted-foreground">{t("contentsText")}</p>
            <ol className="mt-8 grid gap-3 md:grid-cols-2">
              {guide.chapters.map((chapter, i) => (
                <li key={chapter.page}>
                  <a
                    href={`${guideFile(locale === "en" ? "en" : "fr")}#page=${chapter.page}`}
                    target="_blank"
                    rel="noopener"
                    className="flex h-full items-center gap-4 rounded-2xl border bg-card p-4 shadow-sm outline-none transition-colors hover:bg-brand-soft focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "grid size-11 shrink-0 place-items-center rounded-2xl font-bold",
                        chipTone(i)
                      )}
                    >
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold">{chapter.title}</span>
                      <span className="block text-sm text-muted-foreground">
                        {chapter.text}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold text-brand-ink">
                      {t("page", { page: chapter.page })}
                    </span>
                  </a>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-5 py-14 sm:px-8 lg:py-20">
          <h2 className="text-2xl font-bold tracking-[-0.03em] sm:text-3xl">
            {t("inside")}
          </h2>
          <p className="mt-2 text-muted-foreground">{t("insideText")}</p>
          <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {guide.previews.map(({ page, title }) => (
              <li key={page}>
                <a
                  href={`${guideFile(locale === "en" ? "en" : "fr")}#page=${page}`}
                  target="_blank"
                  rel="noopener"
                  className="group block overflow-hidden rounded-2xl border bg-card shadow-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <Image
                    src={guidePicture(locale, page)}
                    alt=""
                    width={1200}
                    height={675}
                    unoptimized
                    className="h-auto w-full border-b"
                  />
                  <span className="flex items-center gap-2.5 p-4 text-sm font-semibold group-hover:text-brand-ink">
                    <FileText aria-hidden className="size-4 shrink-0 text-primary" />
                    <span className="min-w-0 flex-1">{title}</span>
                    <span className="shrink-0 font-medium text-muted-foreground">
                      {t("page", { page })}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="border-t bg-card">
        <p className="mx-auto max-w-7xl px-5 py-6 text-center text-xs leading-relaxed text-balance text-muted-foreground sm:px-8">
          {tApp("copyright", { year: String(new Date().getFullYear()) })}
        </p>
      </footer>
    </div>
  );
}
