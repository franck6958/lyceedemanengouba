import { createElement, type ReactElement } from "react";
import { NextResponse, type NextRequest } from "next/server";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { amountInWords } from "@/lib/amount-words";
import { REGISTRAR_ROLES, requireSession } from "@/lib/auth/session";
import { receiptUrl } from "@/lib/document-token";
import { computeStudentBalance } from "@/lib/fees";
import { canPortalViewStudent } from "@/lib/portal";
import { prisma } from "@/lib/prisma";
import { ReceiptDocument } from "./receipt-document";

/** The receipt of one payment: for the office, the student and the parents. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ locale: string; paymentId: string }> }
) {
  const { locale, paymentId } = await params;
  const profile = await requireSession();
  const payment = await prisma.payment.findFirst({
    where: {
      id: paymentId,
      student: { establishmentId: profile.establishmentId },
    },
    include: {
      student: true,
      schoolYear: true,
      recordedBy: { select: { firstName: true, lastName: true } },
    },
  });
  if (!payment) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (
    !REGISTRAR_ROLES.includes(profile.role) &&
    !(await canPortalViewStudent(profile, payment.studentId))
  ) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const [enrollment, { balance }] = await Promise.all([
    prisma.enrollment.findUnique({
      where: {
        studentId_schoolYearId: {
          studentId: payment.studentId,
          schoolYearId: payment.schoolYearId,
        },
      },
      select: { class: { select: { name: true } } },
    }),
    computeStudentBalance(payment.studentId, payment.schoolYearId),
  ]);

  const lang = locale === "en" ? "en" : "fr";
  const day = new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "fr-FR", {
    dateStyle: "long",
    timeZone: "Africa/Douala",
  });
  // The PDF font has no narrow space, which French puts between thousands.
  const money = (n: number) =>
    `${new Intl.NumberFormat(lang === "en" ? "en-GB" : "fr-FR").format(n).replace(/\u202f/g, "\u00a0")} FCFA`;

  const pdf = await renderToBuffer(
    createElement(ReceiptDocument, {
      lang,
      number: payment.receiptNumber,
      date: day.format(payment.paidAt),
      studentName: `${payment.student.lastName} ${payment.student.firstName}`,
      matricule: payment.student.matricule,
      className: enrollment?.class.name ?? "—",
      year: payment.schoolYear.label,
      amount: money(payment.amount),
      words: amountInWords(payment.amount, lang),
      mobile: payment.method === "mobile_money",
      reference: payment.reference,
      receivedBy: payment.recordedBy
        ? `${payment.recordedBy.lastName} ${payment.recordedBy.firstName}`
        : null,
      remaining: money(Math.max(0, balance)),
      today: day.format(new Date()),
      checkUrl: receiptUrl(payment.id),
    }) as unknown as ReactElement<DocumentProps>
  );

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${payment.receiptNumber}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
