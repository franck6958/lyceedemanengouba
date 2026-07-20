import { randomUUID } from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyWebhookSignature } from "@/lib/payments/mobilemoney";
import { notifyStudentGuardians, paymentTemplate } from "@/lib/notifications";

const SUCCESS = new Set(["success", "successful", "SUCCESSFUL", "completed"]);

export async function POST(request: NextRequest) {
  const raw = await request.text();
  const signature =
    request.headers.get("x-momo-signature") ??
    request.headers.get("x-signature");

  if (!verifyWebhookSignature(raw, signature)) {
    return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
  }

  let payload: {
    externalRef?: string;
    external_reference?: string;
    status?: string;
    providerRef?: string;
  };
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }

  const externalRef = payload.externalRef ?? payload.external_reference;
  if (!externalRef) {
    return NextResponse.json({ error: "missing_ref" }, { status: 400 });
  }

  const tx = await prisma.mobileMoneyTransaction.findUnique({
    where: { externalRef },
  });
  if (!tx) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (tx.status === "success") return NextResponse.json({ ok: true }); // idempotent

  if (!SUCCESS.has(payload.status ?? "")) {
    await prisma.mobileMoneyTransaction.update({
      where: { id: tx.id },
      data: { status: "failed", confirmedAt: new Date() },
    });
    return NextResponse.json({ ok: true });
  }

  // Confirmed: record the payment and link it to the transaction.
  const receiptNumber = `REC-${new Date().getFullYear()}-${randomUUID()
    .slice(0, 8)
    .toUpperCase()}`;
  const payment = await prisma.payment.create({
    data: {
      studentId: tx.studentId,
      schoolYearId: tx.schoolYearId,
      amount: tx.amount,
      method: "mobile_money",
      reference: tx.providerRef ?? externalRef,
      receiptNumber,
    },
  });
  await prisma.mobileMoneyTransaction.update({
    where: { id: tx.id },
    data: { status: "success", confirmedAt: new Date(), paymentId: payment.id },
  });

  const student = await prisma.student.findUnique({
    where: { id: tx.studentId },
    select: { firstName: true, lastName: true },
  });
  if (student) {
    await notifyStudentGuardians(
      tx.establishmentId,
      tx.studentId,
      "fee_payment_recorded",
      (locale) =>
        paymentTemplate(locale, {
          studentName: `${student.lastName} ${student.firstName}`,
          amount: tx.amount,
          receiptNumber,
        })
    );
  }

  return NextResponse.json({ ok: true });
}
