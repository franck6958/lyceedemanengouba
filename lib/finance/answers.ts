import "server-only";
import { getTranslations } from "next-intl/server";
import { toLocale } from "@/i18n/routing";
import { pushToUsers } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";

/** Tells the bursar's phone or computer what the administration answered; the
 *  bell shows it on its own. Never breaks the answer itself. */
export async function pushAnswer(kind: "expense" | "cancellation", id: string) {
  try {
    const answer = kind === "expense" ? await ofExpense(id) : await ofCancellation(id);
    if (!answer?.userId) return;
    const user = await prisma.user.findUnique({
      where: { id: answer.userId },
      select: { preferredLocale: true },
    });
    if (!user) return;
    const t = await getTranslations({
      locale: toLocale(user.preferredLocale),
      namespace: "notifications.kinds",
    });
    await pushToUsers(
      { id: answer.userId },
      {
        title: t(`${kind}_${answer.accepted ? "accepted" : "refused"}`),
        body: [answer.title, answer.note].filter(Boolean).join("\n"),
        url: kind === "expense" ? "/intendance/depenses" : "/intendance/demandes",
      }
    );
  } catch (error) {
    console.error("bursar_answer_push_failed", error);
  }
}

async function ofExpense(id: string) {
  const e = await prisma.expense.findUnique({ where: { id } });
  return (
    e && {
      userId: e.recordedByUserId,
      accepted: e.status === "validated",
      title: `${e.number} · ${e.beneficiary}`,
      note: e.decisionNote,
    }
  );
}

async function ofCancellation(id: string) {
  const c = await prisma.cancellationRequest.findUnique({
    where: { id },
    include: {
      payment: { select: { receiptNumber: true } },
      expense: { select: { number: true } },
    },
  });
  return (
    c && {
      userId: c.requestedByUserId,
      accepted: c.status === "accepted",
      title: c.payment?.receiptNumber ?? c.expense?.number ?? "",
      note: c.decisionNote,
    }
  );
}
