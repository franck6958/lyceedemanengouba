import { randomUUID } from "crypto";
import { after, NextResponse, type NextRequest } from "next/server";
import { schoolToday } from "@/lib/attendance";
import { prisma } from "@/lib/prisma";
import {
  parseMomoStatus,
  verifyWebhookSignature,
} from "@/lib/payments/mobilemoney";
import { notifyStudentGuardians, paymentTemplate } from "@/lib/notifications";

type WebhookPayload = {
  externalRef?: string;
  external_reference?: string;
  status?: unknown;
  amount?: unknown;
  currency?: unknown;
};

export async function POST(request: NextRequest) {
  const raw = await request.text();
  const signature =
    request.headers.get("x-momo-signature") ??
    request.headers.get("x-signature");

  if (!verifyWebhookSignature(raw, signature)) {
    return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
  }

  let payload: WebhookPayload | null;
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }

  const externalRef = payload?.externalRef ?? payload?.external_reference;
  if (!payload || typeof externalRef !== "string" || !externalRef) {
    return NextResponse.json({ error: "missing_ref" }, { status: 400 });
  }

  const tx = await prisma.mobileMoneyTransaction.findUnique({
    where: { externalRef },
  });
  if (!tx) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const status = parseMomoStatus(payload.status);

  if (status === "pending") return NextResponse.json({ ok: true });

  if (status === "unknown") {
    // Leave the transaction pending rather than guess its outcome.
    console.error("[momo] unknown status", { externalRef, status: payload.status });
    return NextResponse.json({ ok: true });
  }

  if (status === "failed") {
    // Only a pending transaction can fail: a late or out-of-order failure
    // must never undo a confirmed payment.
    await prisma.mobileMoneyTransaction.updateMany({
      where: { id: tx.id, status: "pending" },
      data: { status: "failed", confirmedAt: new Date() },
    });
    return NextResponse.json({ ok: true });
  }

  // Never issue a receipt for a sum other than the one requested.
  const amountMismatch =
    payload.amount != null && Number(payload.amount) !== tx.amount;
  const currencyMismatch =
    payload.currency != null && payload.currency !== "XAF";
  if (amountMismatch || currencyMismatch) {
    console.error("[momo] amount mismatch", {
      externalRef,
      expected: tx.amount,
      amount: payload.amount,
      currency: payload.currency,
    });
    return NextResponse.json({ error: "amount_mismatch" }, { status: 422 });
  }

  const receiptNumber = `REC-${new Date().getFullYear()}-${randomUUID()
    .slice(0, 8)
    .toUpperCase()}`;

  // Claim the transaction and record the payment atomically. Concurrent
  // confirmations wait on the row lock, then match nothing; if recording
  // fails, the claim is rolled back so the aggregator's retry can succeed.
  // A transaction marked failed can still be confirmed: the money was taken.
  const recorded = await prisma.$transaction(async (db) => {
    const claim = await db.mobileMoneyTransaction.updateMany({
      where: { id: tx.id, status: { not: "success" } },
      data: { status: "success", confirmedAt: new Date() },
    });
    if (claim.count === 0) return false;

    const payment = await db.payment.create({
      data: {
        establishmentId: tx.establishmentId,
        cashDay: new Date(schoolToday()),
        recordedByName: "Mobile Money",
        studentId: tx.studentId,
        schoolYearId: tx.schoolYearId,
        amount: tx.amount,
        method: "mobile_money",
        reference: tx.providerRef ?? externalRef,
        receiptNumber,
      },
    });
    await db.mobileMoneyTransaction.update({
      where: { id: tx.id },
      data: { paymentId: payment.id },
    });
    return true;
  });

  if (recorded) {
    // Best-effort, once the aggregator has its answer: a notification problem
    // must not make a recorded payment look like a failed webhook.
    after(async () => {
      try {
        const student = await prisma.student.findUnique({
          where: { id: tx.studentId },
          select: { firstName: true, lastName: true },
        });
        if (!student) return;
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
      } catch (error) {
        console.error("[momo] notification failed", { externalRef, error });
      }
    });
  }

  return NextResponse.json({ ok: true });
}
