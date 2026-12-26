"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { BellRing, Check, ShieldCheck, Wallet } from "lucide-react";
import { SchoolCrest } from "@/components/brand-mark";
import { mentionForAverage } from "@/lib/mentions";
import { toLocale } from "@/i18n/routing";

const GRADES = [
  { key: "maths", value: 16.5, bar: "bg-[#c9b2ff]" },
  { key: "french", value: 14, bar: "bg-[#7ff0df]" },
  { key: "english", value: 15, bar: "bg-[#8bebfa]" },
  { key: "biology", value: 17, bar: "bg-[#a5adfb]" },
];
const AVERAGE = GRADES.reduce((sum, g) => sum + g.value, 0) / GRADES.length;
const RING = 2 * Math.PI * 34;

/** Made-up report card that fills in when the page opens. Decorative. */
function AppPreview() {
  const t = useTranslations("auth.preview");
  const format = useFormatter();
  const locale = useLocale();
  const number = (value: number, digits: number) =>
    format.number(value, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });

  return (
    <div aria-hidden className="relative mx-auto w-full max-w-[27rem] select-none pb-12 pt-9">
      <div className="preview-rise rounded-3xl border border-white/20 bg-white/12 p-5 shadow-2xl backdrop-blur-md xl:p-6">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-white/70">{t("term")}</p>
            <p className="mt-0.5 text-lg font-bold tracking-tight">{t("reportCard")}</p>
            <span className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-[#2dd4bf]/25 px-2.5 py-1 text-xs font-semibold text-[#b9fff3]">
              <Check className="size-3" />
              {mentionForAverage(AVERAGE, toLocale(locale))}
            </span>
          </div>
          <div className="relative grid size-[5.5rem] shrink-0 place-items-center">
            <svg viewBox="0 0 80 80" className="absolute inset-0 -rotate-90">
              <circle cx="40" cy="40" r="34" fill="none" stroke="#ffffff26" strokeWidth="7" />
              <circle
                cx="40"
                cy="40"
                r="34"
                fill="none"
                stroke="#7ff0df"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={RING}
                strokeDashoffset={RING * (1 - AVERAGE / 20)}
                className="preview-ring"
                style={{ "--ring-length": RING } as React.CSSProperties}
              />
            </svg>
            <p className="text-center leading-none">
              <span className="block text-lg font-bold tabular-nums">{number(AVERAGE, 2)}</span>
              <span className="mt-1 block text-[0.65rem] text-white/70">/ 20</span>
            </p>
          </div>
        </div>
        <ul className="mt-5 flex flex-col gap-3.5">
          {GRADES.map((grade, i) => (
            <li key={grade.key} className="grid grid-cols-[6.5rem_1fr_2.5rem] items-center gap-3 text-sm">
              <span className="truncate text-white/85">{t(grade.key)}</span>
              <span className="h-2 overflow-hidden rounded-full bg-white/15">
                <span
                  className={`preview-bar block h-full rounded-full ${grade.bar}`}
                  style={{
                    width: `${(grade.value / 20) * 100}%`,
                    animationDelay: `${350 + i * 120}ms`,
                  }}
                />
              </span>
              <span className="text-end font-semibold tabular-nums">{number(grade.value, 1)}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="preview-pop absolute -end-3 top-0 flex items-center gap-2.5 rounded-2xl bg-white px-3.5 py-2.5 text-[#1e1b4b] shadow-2xl [animation-delay:900ms] xl:-end-8">
        <span className="grid size-8 place-items-center rounded-xl bg-[#d9faf3] text-[#0f8f7e]">
          <BellRing className="size-4" />
        </span>
        <span className="text-xs leading-tight">
          <span className="block font-bold">{t("present")}</span>
          <span className="text-[#6b6885]">{t("rollCall")}</span>
        </span>
      </div>
      <div className="preview-pop absolute -start-3 bottom-2 flex items-center gap-2.5 rounded-2xl bg-white px-3.5 py-2.5 text-[#1e1b4b] shadow-2xl [animation-delay:1150ms] xl:-start-8">
        <span className="grid size-8 place-items-center rounded-xl bg-[#f2eafe] text-[#6d3fd1]">
          <Wallet className="size-4" />
        </span>
        <span className="text-xs leading-tight">
          <span className="block font-bold">{t("paid")}</span>
          <span className="text-[#6b6885]">{t("fees")}</span>
        </span>
      </div>
    </div>
  );
}

export function BrandPanel() {
  const t = useTranslations();
  return (
    <section className="sticky top-0 hidden h-svh min-h-[44rem] flex-col justify-between gap-6 overflow-hidden bg-hero p-10 text-white lg:flex xl:px-14">
      <div className="flex items-center gap-4">
        <SchoolCrest width={112} />
        <div className="leading-tight">
          <p className="text-xl font-bold tracking-tight">{t("app.name")}</p>
          <p className="text-sm text-white/75">{t("app.tagline")}</p>
        </div>
      </div>

      <AppPreview />

      <div className="max-w-xl">
        <span className="inline-flex items-center gap-2 text-xs font-semibold text-white/80">
          <ShieldCheck aria-hidden className="size-4 text-[#7ff0df]" />
          {t("auth.brand.eyebrow")}
        </span>
        <h1 className="mt-3 text-balance text-[2.1rem] font-bold leading-[1.1] tracking-[-0.03em] xl:text-[2.6rem]">
          {t("auth.brand.headline")}
        </h1>
        <p className="mt-3 text-sm text-white/75">{t("auth.brand.text")}</p>
      </div>
    </section>
  );
}
