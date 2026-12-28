import { getFormatter, getTranslations } from "next-intl/server";
import { PortalEmpty } from "@/components/portal-empty";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import { ADMIN_ROLES, FINANCE_ROLES, requireFinance } from "@/lib/auth/session";
import { expenseSelect } from "@/lib/finance/expenses";
import { prisma } from "@/lib/prisma";
import { ExpenseList } from "../depenses/expense-list";
import { Decision } from "./decision";

const ANSWERED = 50;

/** What the administration answers: expenses above the threshold, then requests
 *  to cancel an entry, those waiting first. */
export default async function RequestsPage() {
  const profile = await requireFinance(...FINANCE_ROLES);
  const { establishmentId } = profile;
  const isAdmin = ADMIN_ROLES.includes(profile.role);
  const include = {
    payment: {
      select: {
        receiptNumber: true,
        amount: true,
        method: true,
        paidAt: true,
        reversedBy: { select: { receiptNumber: true } },
        student: { select: { id: true, firstName: true, lastName: true } },
      },
    },
    expense: {
      select: {
        number: true,
        amount: true,
        method: true,
        beneficiary: true,
        createdAt: true,
        reversedBy: { select: { number: true } },
      },
    },
  };
  const [t, tMethods, format, expenses, waiting, answered] = await Promise.all([
    getTranslations("intendance"),
    getTranslations("paymentMethods"),
    getFormatter(),
    prisma.expense.findMany({
      where: { establishmentId, status: "pending" },
      select: expenseSelect,
      orderBy: { createdAt: "asc" },
    }),
    prisma.cancellationRequest.findMany({
      where: { establishmentId, status: "pending" },
      include,
      orderBy: { createdAt: "asc" },
    }),
    prisma.cancellationRequest.findMany({
      where: { establishmentId, status: { not: "pending" } },
      include,
      orderBy: { decidedAt: "desc" },
      take: ANSWERED,
    }),
  ]);
  const requests = [...waiting, ...answered];
  const day = (date: Date) =>
    format.dateTime(date, {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: "Africa/Douala",
    });

  return (
    <>
      <section className="rounded-2xl border bg-grad-soft p-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {t("pages.requests")}
        </h1>
      </section>
      {expenses.length > 0 && (
        <section className="flex flex-col gap-4">
          <Heading title={t("expenses.waiting")} hint={t("expenses.waitingHint")} />
          <div className="rounded-2xl border bg-card p-5 shadow-sm">
            <ExpenseList
              expenses={expenses}
              below={(e) =>
                isAdmin &&
                e.recordedByUserId !== profile.id && (
                  <Decision kind="expense" requestId={e.id} />
                )
              }
            />
          </div>
        </section>
      )}
      <Heading title={t("requests.title")} hint={t("requests.hint")} />
      {requests.length === 0 ? (
        <PortalEmpty message={t("requests.none")} />
      ) : (
        <ul className="grid items-start gap-4 lg:grid-cols-2">
          {requests.map((r) => {
            const { payment, expense } = r;
            // The database keeps one or the other.
            const entry = payment
              ? {
                  ...payment,
                  number: payment.receiptNumber,
                  date: payment.paidAt,
                  cancelledBy: payment.reversedBy?.receiptNumber,
                }
              : {
                  ...expense!,
                  date: expense!.createdAt,
                  cancelledBy: expense!.reversedBy?.number,
                };
            return (
              <li
                key={r.id}
                className="flex min-w-0 flex-col gap-4 rounded-2xl border bg-card p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    {payment ? (
                      <Link
                        href={`/intendance/scolarite/${payment.student.id}`}
                        className="font-bold wrap-break-word hover:underline"
                      >
                        {payment.student.lastName} {payment.student.firstName}
                      </Link>
                    ) : (
                      <p className="font-bold wrap-break-word">
                        {t("expenses.one")} · {expense!.beneficiary}
                      </p>
                    )}
                    <p className="text-sm text-muted-foreground">
                      {entry.number} ·{" "}
                      {tMethods.has(entry.method as "cash")
                        ? tMethods(entry.method as "cash")
                        : entry.method}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {day(entry.date)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <p className="font-bold tabular-nums">
                      {format.number(entry.amount)}&nbsp;FCFA
                    </p>
                    <Badge
                      variant={r.status === "refused" ? "destructive" : "secondary"}
                    >
                      {t(`requests.${r.status}`)}
                    </Badge>
                  </div>
                </div>
                <div className="rounded-xl bg-muted/50 px-4 py-3 text-sm">
                  <p className="wrap-break-word">{r.reason}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {r.requestedByName} · {day(r.createdAt)}
                  </p>
                </div>
                {r.decidedAt && (
                  <div className="text-sm">
                    {entry.cancelledBy && r.status === "accepted" && (
                      <p className="font-semibold">
                        {t("requests.entry", {
                          number: entry.cancelledBy,
                        })}
                      </p>
                    )}
                    {r.decisionNote && (
                      <p className="wrap-break-word">{r.decisionNote}</p>
                    )}
                    <p className="mt-1 text-xs text-muted-foreground">
                      {r.decidedByName} · {day(r.decidedAt)}
                    </p>
                  </div>
                )}
                {r.status === "pending" &&
                  isAdmin &&
                  r.requestedByUserId !== profile.id && (
                    <Decision kind="cancellation" requestId={r.id} />
                  )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function Heading({ title, hint }: { title: string; hint: string }) {
  return (
    <div>
      <h2 className="text-lg font-bold tracking-tight">{title}</h2>
      <p className="text-sm text-muted-foreground">{hint}</p>
    </div>
  );
}
