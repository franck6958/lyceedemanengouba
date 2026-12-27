import { getFormatter, getTranslations } from "next-intl/server";
import { PortalEmpty } from "@/components/portal-empty";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import { ADMIN_ROLES, FINANCE_ROLES, requireFinance } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { Decision } from "./decision";

const ANSWERED = 50;

/** Requests to cancel a payment: those waiting first, then the last answers. */
export default async function RequestsPage() {
  const profile = await requireFinance(...FINANCE_ROLES);
  const { establishmentId } = profile;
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
  };
  const [t, tMethods, format, waiting, answered] = await Promise.all([
    getTranslations("intendance"),
    getTranslations("paymentMethods"),
    getFormatter(),
    prisma.cancellationRequest.findMany({
      where: { establishmentId, status: "pending", paymentId: { not: null } },
      include,
      orderBy: { createdAt: "asc" },
    }),
    prisma.cancellationRequest.findMany({
      where: {
        establishmentId,
        status: { not: "pending" },
        paymentId: { not: null },
      },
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
          {t("requests.title")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("requests.hint")}</p>
      </section>
      {requests.length === 0 ? (
        <PortalEmpty message={t("requests.none")} />
      ) : (
        <ul className="grid items-start gap-4 lg:grid-cols-2">
          {requests.map((r) => {
            const payment = r.payment!;
            const name = `${payment.student.lastName} ${payment.student.firstName}`;
            return (
              <li
                key={r.id}
                className="flex min-w-0 flex-col gap-4 rounded-2xl border bg-card p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <Link
                      href={`/intendance/scolarite/${payment.student.id}`}
                      className="font-bold wrap-break-word hover:underline"
                    >
                      {name}
                    </Link>
                    <p className="text-sm text-muted-foreground">
                      {payment.receiptNumber} ·{" "}
                      {tMethods.has(payment.method as "cash")
                        ? tMethods(payment.method as "cash")
                        : payment.method}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {day(payment.paidAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <p className="font-bold tabular-nums">
                      {format.number(payment.amount)}&nbsp;FCFA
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
                    {payment.reversedBy && r.status === "accepted" && (
                      <p className="font-semibold">
                        {t("requests.entry", {
                          number: payment.reversedBy.receiptNumber,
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
                  ADMIN_ROLES.includes(profile.role) &&
                  r.requestedByUserId !== profile.id && <Decision requestId={r.id} />}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
