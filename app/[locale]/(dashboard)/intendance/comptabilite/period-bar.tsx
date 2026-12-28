import { useTranslations } from "next-intl";
import { FileSpreadsheet, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import type { Period } from "@/lib/finance/book";
import { cn } from "@/lib/utils";
import { Field } from "./form-parts";

/** The dates, a few usual periods, and the same thing on paper or in Excel. */
export function PeriodBar({
  type,
  period,
  usual,
}: {
  type: "journal" | "bilan";
  period: Period;
  usual: { label: string; period: Period }[];
}) {
  const t = useTranslations("accounting");
  const query = ({ from, to }: Period) => `from=${from}&to=${to}`;
  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-end justify-between gap-4">
        {/* Works without a script: the dates go in the address. */}
        <form key={query(period)} className="flex flex-wrap items-end gap-3">
          <Field id="from" label={t("from")}>
            <Input id="from" name="from" type="date" required defaultValue={period.from} className="w-40" />
          </Field>
          <Field id="to" label={t("to")}>
            <Input id="to" name="to" type="date" required defaultValue={period.to} className="w-40" />
          </Field>
          <Button type="submit" variant="outline">
            {t("show")}
          </Button>
        </form>
        <div className="flex flex-wrap gap-2">
          {(["pdf", "xlsx"] as const).map((file) => {
            const Icon = file === "pdf" ? FileText : FileSpreadsheet;
            return (
              <Button key={file} asChild variant="outline" size="sm">
                <a
                  href={`export?type=${type}&format=${file}&${query(period)}`}
                  target={file === "pdf" ? "_blank" : undefined}
                  rel="noreferrer"
                >
                  <Icon className="size-4" />
                  {file === "pdf" ? "PDF" : "Excel"}
                </a>
              </Button>
            );
          })}
        </div>
      </div>
      <ul className="flex flex-wrap gap-2">
        {usual.map((u) => {
          const active = query(u.period) === query(period);
          return (
            <li key={u.label}>
              <Link
                href={`/intendance/comptabilite/${type}?${query(u.period)}`}
                aria-current={active ? "true" : undefined}
                className={cn(
                  "inline-block rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                  active
                    ? "border-transparent bg-brand-soft text-brand-ink"
                    : "text-muted-foreground hover:bg-muted"
                )}
              >
                {u.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
