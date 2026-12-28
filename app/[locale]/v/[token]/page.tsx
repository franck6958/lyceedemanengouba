import type { Metadata } from "next";
import { connection } from "next/server";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { CheckPage } from "@/components/check-page";
import { readDocumentToken } from "@/lib/document-token";
import { isMethod } from "@/lib/finance/methods";
import { prisma } from "@/lib/prisma";
import { computeReportCards } from "@/lib/report-card";
import { SCHOOL } from "@/lib/school";
import { localName, periodName } from "@/lib/names";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("documentCheck");
  return {
    title: t("title"),
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

type Document = {
  kind: "receipt" | "cancelledReceipt" | "reportCard" | "certificate";
  name: string;
  /** Printed on the document too: what to compare, line by line. */
  rows: [string, string][];
  marks?: [string, string][];
};

/** Says what the school's records hold for a signed code, or nothing. */
async function readDocument(token: string): Promise<Document | null> {
  const code = readDocumentToken(token);
  if (!code) return null;
  const [t, tMethods, format, locale] = await Promise.all([
    getTranslations("documentCheck"),
    getTranslations("paymentMethods"),
    getFormatter(),
    getLocale(),
  ]);
  const [id, extra] = code.parts;
  const longDate = (date: Date) =>
    format.dateTime(date, { dateStyle: "long", timeZone: "Africa/Douala" });

  if (code.kind === "receipt") {
    const payment = await prisma.payment.findUnique({
      where: { id },
      include: {
        student: true,
        schoolYear: true,
        reversedBy: { select: { receiptNumber: true, paidAt: true } },
      },
    });
    if (!payment || payment.reversesId) return null;
    const { reversedBy } = payment;
    return {
      kind: reversedBy ? "cancelledReceipt" : code.kind,
      name: `${payment.student.lastName} ${payment.student.firstName}`,
      rows: [
        [t("number"), payment.receiptNumber],
        [t("amount"), `${format.number(payment.amount)}\u00a0FCFA`],
        [t("paidOn"), longDate(payment.paidAt)],
        ...(reversedBy
          ? [
              [t("cancelledOn"), longDate(reversedBy.paidAt)],
              [t("cancelledBy"), reversedBy.receiptNumber],
            ] satisfies [string, string][]
          : []),
        [
          t("method"),
          tMethods(isMethod(payment.method) ? payment.method : "cash"),
        ],
        [t("matricule"), payment.student.matricule],
        [t("year"), payment.schoolYear.label],
      ],
    };
  }

  const enrollment = await prisma.enrollment.findUnique({
    where: { id },
    include: { student: true, class: true, schoolYear: true },
  });
  if (!enrollment || !extra) return null;
  const { student, class: klass, schoolYear } = enrollment;
  const name = `${student.lastName} ${student.firstName}`;
  const identity: [string, string][] = [
    [t("matricule"), student.matricule],
    [t("class"), klass.name],
    [t("year"), schoolYear.label],
  ];

  if (code.kind === "certificate") {
    return {
      kind: code.kind,
      name,
      rows: [
        ...identity,
        [
          t("issuedOn"),
          format.dateTime(new Date(`${extra}T00:00:00Z`), {
            dateStyle: "long",
            timeZone: "UTC",
          }),
        ],
        ...(student.dob
          ? [
              [
                t("dob"),
                format.dateTime(student.dob, {
                  dateStyle: "long",
                  timeZone: "UTC",
                }),
              ] satisfies [string, string],
            ]
          : []),
      ],
    };
  }

  const data = (await computeReportCards([student.id], klass, extra))?.get(
    student.id
  );
  if (!data) return null;
  const mark = (n: number | null) =>
    n === null
      ? "—"
      : format.number(n, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
  return {
    kind: code.kind,
    name,
    rows: [
      ...identity,
      [t("term"), periodName(data.termName, locale)],
      [t("average"), `${mark(data.average)} / 20`],
      [t("rank"), data.rank === null ? "—" : `${data.rank} / ${data.classSize}`],
    ],
    marks: data.groups.flatMap((group) =>
      group.rows.map((row): [string, string] => [
        localName(row, locale),
        mark(row.average),
      ])
    ),
  };
}

/** Opened by the QR code of a receipt, a report card or a certificate. */
export default async function DocumentCheckPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  // Never kept: it shows the school's records as they are now.
  await connection();
  const { token } = await params;
  const [t, document] = await Promise.all([
    getTranslations("documentCheck"),
    readDocument(token),
  ]);

  return (
    <CheckPage
      school={t("school")}
      title={t("title")}
      valid={document !== null && document.kind !== "cancelledReceipt"}
      heading={t(document ? `${document.kind}.title` : "unknown.title")}
      text={t(document ? `${document.kind}.text` : "unknown.text")}
      note={document ? t("compare") : t("ask", { phone: SCHOOL.phone })}
    >
      {document && (
        <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
          <h2 className="border-b bg-grad-soft p-5 text-xl font-extrabold tracking-tight wrap-break-word">
            {document.name}
          </h2>
          <Rows rows={document.rows} />
          {document.marks && document.marks.length > 0 && (
            <>
              <h3 className="border-y bg-muted/60 px-5 py-2.5 text-sm font-bold">
                {t("marks")}
              </h3>
              <Rows rows={document.marks} />
            </>
          )}
        </section>
      )}
    </CheckPage>
  );
}

function Rows({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="divide-y px-5 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4 py-3">
          <dt className="min-w-0 text-muted-foreground">{label}</dt>
          <dd className="min-w-0 text-end font-semibold wrap-break-word tabular-nums">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
