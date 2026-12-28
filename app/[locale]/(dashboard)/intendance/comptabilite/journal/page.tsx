import { getFormatter, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { PortalEmpty } from "@/components/portal-empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { FINANCE_ROLES, requireFinance } from "@/lib/auth/session";
import { getJournal } from "@/lib/finance/book";
import {
  bookDay,
  lineLabel,
  methodLabel,
  periodLabel,
} from "@/lib/finance/book-labels";
import { readPeriod } from "@/lib/finance/period";
import { cn } from "@/lib/utils";
import { PeriodBar } from "../period-bar";
import { usualPeriods } from "../usual-periods";
import { JournalPager } from "./journal-pager";

const LINES = 25;

/** Every entry of the book over a period, with the balances after each one. */
export default async function JournalPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { establishmentId } = await requireFinance(...FINANCE_ROLES);
  const sp = await searchParams;
  const period = readPeriod(sp);
  const [t, tMethods, format, usual, { opening, lines, closing }] =
    await Promise.all([
      getTranslations("accounting"),
      getTranslations("paymentMethods"),
      getFormatter(),
      usualPeriods(establishmentId),
      getJournal(establishmentId, period),
    ]);
  const pages = Math.max(1, Math.ceil(lines.length / LINES));
  const page = Math.min(pages, Math.max(1, parseInt(String(sp.page), 10) || 1));
  const shown = lines.slice((page - 1) * LINES, page * LINES);
  const amount = (n: number) => (n === 0 ? "" : `${n > 0 ? "+" : ""}${format.number(n)}`);
  const balance = (title: string, { cash, bank }: typeof opening) => (
    <TableRow className="bg-muted/40 font-semibold">
      <TableCell colSpan={5}>{title}</TableCell>
      <TableCell className="text-end tabular-nums">{format.number(cash)}</TableCell>
      <TableCell className="text-end tabular-nums">{format.number(bank)}</TableCell>
    </TableRow>
  );

  return (
    <>
      <section className="rounded-2xl border bg-grad-soft p-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {t("pages.journal")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {periodLabel(format, period)} · {t("inFrancs")}
        </p>
      </section>
      <PeriodBar type="journal" period={period} usual={usual} />
      {lines.length === 0 && <PortalEmpty message={t("noEntry")} />}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("date")}</TableHead>
            <TableHead>{t("number")}</TableHead>
            <TableHead>{t("entry")}</TableHead>
            <TableHead className="text-end">{t("cash")}</TableHead>
            <TableHead className="text-end">{t("bank")}</TableHead>
            <TableHead className="text-end">{t("cashAfter")}</TableHead>
            <TableHead className="text-end">{t("bankAfter")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {page === 1 && balance(t("opening"), opening)}
          {shown.map((line) => (
            <TableRow key={line.id}>
              <TableCell className="whitespace-nowrap tabular-nums">
                {bookDay(format, line.day)}
              </TableCell>
              <TableCell>
                {line.number ? <Badge variant="secondary">{line.number}</Badge> : "—"}
              </TableCell>
              <TableCell className="min-w-52 font-medium whitespace-normal">
                {lineLabel(t, line)}
                {line.method && (
                  <span className="block text-xs font-normal text-muted-foreground">
                    {methodLabel(tMethods, line.method)}
                  </span>
                )}
              </TableCell>
              {([line.cash, line.bank] as const).map((n, i) => (
                <TableCell
                  key={i}
                  className={cn(
                    "text-end font-semibold whitespace-nowrap tabular-nums",
                    n < 0 && "text-destructive",
                    n > 0 && "text-success"
                  )}
                >
                  {amount(n)}
                </TableCell>
              ))}
              <TableCell className="text-end whitespace-nowrap text-muted-foreground tabular-nums">
                {format.number(line.after.cash)}
              </TableCell>
              <TableCell className="text-end whitespace-nowrap text-muted-foreground tabular-nums">
                {format.number(line.after.bank)}
              </TableCell>
            </TableRow>
          ))}
          {page === pages && balance(t("closing"), closing)}
        </TableBody>
      </Table>
      <JournalPager page={page} total={lines.length} pageSize={LINES} period={period} />
    </>
  );
}
