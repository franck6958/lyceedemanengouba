import { createElement, type ReactElement } from "react";
import { NextResponse, type NextRequest } from "next/server";
import { type DocumentProps, renderToBuffer } from "@react-pdf/renderer";
import { createFormatter, createTranslator } from "next-intl";
import { FINANCE_ROLES, requireFinance } from "@/lib/auth/session";
import { buildWorkbook, XLSX_CONTENT_TYPE, type XlsxSheet } from "@/lib/exports";
import { getJournal, getReport } from "@/lib/finance/book";
import {
  bookDay,
  categoryLabel,
  lineLabel,
  methodLabel,
  monthLabel,
  periodLabel,
} from "@/lib/finance/book-labels";
import { readPeriod } from "@/lib/finance/period";
import { BookDocument, type BookTable } from "./book-document";

/** A whole year on paper takes half a minute, or more. */
export const maxDuration = 300;

/** The book or the report of a period, as a PDF to sign or an Excel file whose
 *  amounts can be added up. In French or English, like the other documents. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ locale: string }> }
) {
  const { establishmentId } = await requireFinance(...FINANCE_ROLES);
  const query = Object.fromEntries(request.nextUrl.searchParams);
  const period = readPeriod(query);
  const isReport = query.type === "bilan";
  const isExcel = query.format === "xlsx";
  const locale = (await params).locale === "en" ? "en" : "fr";
  const messages = (await import(`@/messages/${locale}.json`)).default;
  const t = createTranslator({ locale, messages, namespace: "accounting" });
  const tMethods = createTranslator({ locale, messages, namespace: "paymentMethods" });
  const tCategories = createTranslator({ locale, messages, namespace: "expenseCategories" });
  const format = createFormatter({
    locale: locale === "en" ? "en-GB" : "fr-FR",
    timeZone: "Africa/Douala",
  });
  const name = `${isReport ? "bilan" : "journal"}-${period.from}-${period.to}`;
  const headers = (type: string, disposition: string, ext: string) => ({
    "Content-Type": type,
    "Content-Disposition": `${disposition}; filename="${name}.${ext}"`,
    "Cache-Control": "private, no-store",
  });

  const { sheets, tables } = isReport ? await report() : await journal();
  if (isExcel) {
    return new NextResponse(await buildWorkbook(sheets), {
      headers: headers(XLSX_CONTENT_TYPE, "attachment", "xlsx"),
    });
  }
  const pdf = await renderToBuffer(
    createElement(BookDocument, {
      title: t(isReport ? "pages.report" : "pages.journal"),
      subtitle: `${periodLabel(format, period)} · ${t("inFrancs")}`,
      printed: t("printed", {
        date: format.dateTime(new Date(), { dateStyle: "short", timeStyle: "short" }),
      }),
      tables,
      signatures: [t("signBursar"), t("signPrincipal")],
    }) as unknown as ReactElement<DocumentProps>
  );
  return new NextResponse(new Uint8Array(pdf), {
    headers: headers("application/pdf", "inline", "pdf"),
  });

  /** The font has no narrow space, which French puts between thousands. */
  function number(n: number) {
    return format.number(n).replace(/\u202f/g, "\u00a0");
  }

  async function journal(): Promise<{ sheets: XlsxSheet[]; tables: BookTable[] }> {
    const { opening, lines, closing } = await getJournal(establishmentId, period);
    const signed = (n: number) => (n === 0 ? "" : `${n > 0 ? "+" : ""}${number(n)}`);
    const balance = (title: string, b: typeof opening) => ({
      strong: true,
      cells: ["", "", title, "", "", "", number(b.cash), number(b.bank)],
    });
    return {
      sheets: isExcel
        ? [
            {
              name: t("pages.journal"),
              columns: [
                { header: t("date"), key: "day", width: 12 },
                { header: t("number"), key: "number", width: 18 },
                { header: t("entry"), key: "label", width: 60 },
                { header: t("method"), key: "method", width: 16 },
                { header: t("cash"), key: "cash", width: 14 },
                { header: t("bank"), key: "bank", width: 14 },
                { header: t("cashAfter"), key: "cashAfter", width: 16 },
                { header: t("bankAfter"), key: "bankAfter", width: 16 },
              ],
              rows: [
                { label: t("opening"), cashAfter: opening.cash, bankAfter: opening.bank },
                ...lines.map((l) => ({
                  day: bookDay(format, l.day),
                  number: l.number,
                  label: lineLabel(t, l),
                  method: methodLabel(tMethods, l.method),
                  cash: l.cash || null,
                  bank: l.bank || null,
                  cashAfter: l.after.cash,
                  bankAfter: l.after.bank,
                })),
                { label: t("closing"), cashAfter: closing.cash, bankAfter: closing.bank },
              ],
            },
          ]
        : [],
      tables: [
        {
          columns: [
            { label: t("date"), width: 8 },
            { label: t("number"), width: 16 },
            { label: t("entry"), width: 30 },
            { label: t("method"), width: 10 },
            { label: t("cash"), width: 9, end: true },
            { label: t("bank"), width: 9, end: true },
            { label: t("cashAfter"), width: 9, end: true },
            { label: t("bankAfter"), width: 9, end: true },
          ],
          rows: [
            balance(t("opening"), opening),
            ...lines.map((l) => ({
              cells: [
                bookDay(format, l.day),
                l.number ?? "",
                lineLabel(t, l),
                methodLabel(tMethods, l.method),
                signed(l.cash),
                signed(l.bank),
                number(l.after.cash),
                number(l.after.bank),
              ],
            })),
            balance(t("closing"), closing),
          ],
        },
      ],
    };
  }

  async function report(): Promise<{ sheets: XlsxSheet[]; tables: BookTable[] }> {
    const r = await getReport(establishmentId, period);
    const parts: { title: string; rows: [string, number][]; strong?: number }[] = [
      {
        title: t("fromTo"),
        rows: [
          [t("opening"), r.opening.cash + r.opening.bank],
          [t("received"), r.received],
          [t("spent"), 0 - r.spent],
          [t("adjusted"), r.adjusted],
          [t("gaps"), r.gaps],
          [t("closing"), r.closing.cash + r.closing.bank],
          [t("inCash"), r.closing.cash],
          [t("atBank"), r.closing.bank],
        ],
        strong: 5,
      },
      {
        title: t("received"),
        rows: [
          ...r.byMethod.map(([m, n]): [string, number] => [methodLabel(tMethods, m), n]),
          [t("total"), r.received],
        ],
        strong: r.byMethod.length,
      },
      { title: t("byYear"), rows: r.byYear },
      {
        title: t("spent"),
        rows: [
          ...r.byCategory.map(([c, n]): [string, number] => [
            categoryLabel(tCategories, c),
            n,
          ]),
          [t("total"), r.spent],
        ],
        strong: r.byCategory.length,
      },
    ];
    const months = [t("month"), t("received"), t("spent"), t("result")];
    return {
      sheets: [
        {
          name: t("pages.report"),
          columns: [
            { header: t("section"), key: "part", width: 34 },
            { header: t("entry"), key: "label", width: 40 },
            { header: t("amount"), key: "amount", width: 18 },
          ],
          rows: parts.flatMap(({ title, rows }) =>
            rows.map(([label, amount]) => ({ part: title, label, amount }))
          ),
        },
        {
          name: t("byMonth"),
          columns: months.map((header, i) => ({
            header,
            key: ["month", "received", "spent", "result"][i],
            width: 20,
          })),
          rows: r.months.map((m) => ({
            ...m,
            month: monthLabel(format, m.month),
            result: m.received - m.spent,
          })),
        },
      ],
      tables: [
        ...parts
          .filter(({ rows }) => rows.length > 0)
          .map(({ title, rows, strong }) => ({
            title,
            columns: [
              { label: t("entry"), width: 70 },
              { label: t("amount"), width: 30, end: true },
            ],
            rows: rows.map(([label, amount], i) => ({
              cells: [label, number(amount)],
              strong: i === strong,
            })),
          })),
        ...(r.months.length > 1
          ? [
              {
                title: t("byMonth"),
                columns: months.map((label, i) => ({
                  label,
                  width: i === 0 ? 40 : 20,
                  end: i > 0,
                })),
                rows: r.months.map((m) => ({
                  cells: [
                    monthLabel(format, m.month),
                    number(m.received),
                    number(m.spent),
                    number(m.received - m.spent),
                  ],
                })),
              },
            ]
          : []),
      ],
    };
  }
}
