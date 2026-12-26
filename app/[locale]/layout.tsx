import type { Metadata, Viewport } from "next";
import { Geist_Mono, Inter, Noto_Sans_Arabic } from "next/font/google";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/theme-provider";
import { OutdatedPage } from "@/components/outdated-page";
import { PwaRegistrar } from "@/components/pwa-registrar";
import { TextDirection } from "@/components/text-direction";
import { isRtl, routing } from "@/i18n/routing";
import "../globals.css";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#8b7cf6" },
    { media: "(prefers-color-scheme: dark)", color: "#10111b" },
  ],
};

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

/** Downloaded only by the pages that show Arabic letters. */
const arabic = Noto_Sans_Arabic({
  variable: "--font-arabic",
  subsets: ["arabic"],
  preload: false,
  // A substitute for its measures would also replace the Latin letters.
  adjustFontFallback: false,
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "app" });
  return {
    title: t("name"),
    description: t("tagline"),
    applicationName: "LYMANKONG",
    appleWebApp: {
      capable: true,
      title: "LYMANKONG",
      statusBarStyle: "default",
    },
    icons: { apple: "/icons/180.png?v=3" },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  // Lets the public pages be static, served from the nearest CDN location.
  setRequestLocale(locale);
  const dir = isRtl(locale) ? "rtl" : "ltr";

  return (
    <html
      lang={locale}
      dir={dir}
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${inter.variable} ${geistMono.variable} ${arabic.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <NextIntlClientProvider>
          <ThemeProvider
            attribute="class"
            defaultTheme="system"
            enableSystem
            disableTransitionOnChange
          >
            <TextDirection dir={dir}>{children}</TextDirection>
            <Toaster dir={dir} />
            <PwaRegistrar />
            <OutdatedPage />
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
