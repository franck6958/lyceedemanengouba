import "server-only";
import { logAudit } from "@/lib/audit";
import type { SessionProfile } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import type { CancellationValues, DecisionValues } from "@/lib/validation/finance";
import {
  actorName,
  nextNumber,
  openDay,
  refusal,
  writeInBook,
} from "./ledger";

// A payment or an expense is never changed: the bursar asks, the administration
// answers. Rights are checked by the caller.

/** Asks the administration to cancel an entry; nothing changes until then. */
export async function requestCancellation(
  profile: SessionProfile,
  values: CancellationValues
) {
  const { establishmentId } = profile;
  const { payment_id: paymentId, expense_id: expenseId } = values;
  try {
    return await writeInBook(establishmentId, async (tx) => {
      const payment =
        paymentId &&
        (await tx.payment.findFirst({
          where: { id: paymentId, establishmentId },
          select: { receiptNumber: true },
        }));
      const expense =
        expenseId &&
        (await tx.expense.findFirst({
          where: { id: expenseId, establishmentId },
          select: { number: true },
        }));
      if (!payment && !expense) return { error: "not_found" as const };
      const request = await tx.cancellationRequest.create({
        data: {
          establishmentId,
          ...(payment ? { paymentId } : { expenseId }),
          reason: values.reason,
          requestedByUserId: profile.id,
          requestedByName: await actorName(tx, profile),
        },
      });
      await logAudit(
        profile,
        "request",
        "cancellation",
        request.id,
        {
          ...(payment && { receipt: payment.receiptNumber }),
          ...(expense && { expense: expense.number }),
          reason: values.reason,
        },
        tx
      );
      return { success: true as const };
    });
  } catch (error) {
    return refusal(error);
  }
}

/**
 * The administration's answer. Accepted, a second entry with the opposite
 * amount is written; the first one stays as it was.
 */
export async function decideCancellation(
  profile: SessionProfile,
  values: DecisionValues
) {
  const { establishmentId } = profile;
  try {
    return await writeInBook(establishmentId, async (tx) => {
      const request = await tx.cancellationRequest.findFirst({
        where: { id: values.request_id, establishmentId },
        include: { payment: true, expense: true },
      });
      if (!request) return { error: "not_found" as const };
      if (request.status !== "pending") return { error: "answered" as const };

      const name = await actorName(tx, profile);
      await tx.cancellationRequest.update({
        where: { id: request.id },
        data: {
          status: values.accept ? "accepted" : "refused",
          decidedByUserId: profile.id,
          decidedByName: name,
          decidedAt: new Date(),
          decisionNote: values.note || null,
        },
      });
      const { payment, expense } = request;
      let number: string | null = null;
      if (values.accept) {
        number = await nextNumber(tx, establishmentId, "ANN");
        const cashDay = await openDay(tx, establishmentId);
        if (payment) {
          await tx.payment.create({
            data: {
              establishmentId,
              studentId: payment.studentId,
              schoolYearId: payment.schoolYearId,
              amount: -payment.amount,
              method: payment.method,
              reference: payment.reference,
              receiptNumber: number,
              cashDay,
              reversesId: payment.id,
              recordedById: profile.staffId,
              recordedByUserId: profile.id,
              recordedByName: name,
            },
          });
        }
        if (expense) {
          await tx.expense.create({
            data: {
              establishmentId,
              schoolYearId: expense.schoolYearId,
              number,
              category: expense.category,
              beneficiary: expense.beneficiary,
              reason: request.reason,
              amount: -expense.amount,
              method: expense.method,
              reference: expense.reference,
              status: "validated",
              cashDay,
              reversesId: expense.id,
              recordedByUserId: profile.id,
              recordedByName: name,
            },
          });
        }
      }
      await logAudit(
        profile,
        values.accept ? "accept" : "refuse",
        "cancellation",
        request.id,
        {
          ...(payment && { receipt: payment.receiptNumber, amount: payment.amount }),
          ...(expense && { expense: expense.number, amount: expense.amount }),
          ...(number ? { cancelledBy: number } : {}),
          ...(values.note ? { note: values.note } : {}),
        },
        tx
      );
      return { success: true as const, number };
    });
  } catch (error) {
    return refusal(error);
  }
}

/** What waits for the administration: cancellations, and expenses above the
 *  threshold. */
export async function countWaiting(establishmentId: string) {
  const where = { establishmentId, status: "pending" as const };
  const [cancellations, expenses] = await Promise.all([
    prisma.cancellationRequest.count({ where }),
    prisma.expense.count({ where }),
  ]);
  return cancellations + expenses;
}
