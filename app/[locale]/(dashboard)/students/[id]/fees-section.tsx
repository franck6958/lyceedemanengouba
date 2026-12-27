import { useFormatter, useTranslations } from "next-intl";
import { CircleCheck } from "lucide-react";
import { PaymentList } from "@/components/payment-list";
import { RingGauge } from "@/components/ring-gauge";
import type { PaymentItem } from "@/lib/finance/payments";
import { Panel, PanelEmpty } from "./panel";

/** What the student has paid and still owes this year. */
export function FeesSummary({
  totalDue,
  totalPaid,
}: {
  totalDue: number;
  totalPaid: number;
}) {
  const t = useTranslations("portal.fees");
  const format = useFormatter();
  const money = (n: number) => `${format.number(n)}\u00a0FCFA`;
  const balance = totalDue - totalPaid;
  // Rounded down: 100 % only once everything is paid.
  const percent =
    totalDue > 0 ? Math.min(100, Math.floor((totalPaid / totalDue) * 100)) : 0;

  return (
    <section className="flex flex-wrap items-center gap-x-8 gap-y-5 rounded-2xl bg-hero p-5 text-white shadow-sm sm:p-6">
      <RingGauge percent={percent}>
        <span className="text-3xl font-bold tracking-tight tabular-nums">
          {percent}&nbsp;%
        </span>
        <span className="text-sm text-white/80">{t("paidLabel")}</span>
      </RingGauge>
      <div className="min-w-0 flex-1 basis-32">
        <h2 className="text-sm font-medium text-white/80">
          {t(balance < 0 ? "credit" : "balance")}
        </h2>
        <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums sm:text-3xl">
          {money(Math.abs(balance))}
        </p>
        {totalDue > 0 && balance <= 0 && (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-sm font-semibold">
            <CircleCheck aria-hidden className="size-4 shrink-0" />
            {t("settled")}
          </p>
        )}
      </div>
      <dl className="grid grid-cols-2 gap-x-8 gap-y-3 max-sm:w-full max-sm:border-t max-sm:border-white/20 max-sm:pt-4">
        {[
          { label: t("totalPaid"), value: totalPaid },
          { label: t("totalDue"), value: totalDue },
        ].map(({ label, value }) => (
          <div key={label}>
            <dt className="text-sm text-white/80">{label}</dt>
            <dd className="mt-0.5 font-bold tracking-tight tabular-nums sm:text-lg">
              {money(value)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function PaymentsSection({
  yearId,
  payments,
}: {
  yearId: string;
  payments: PaymentItem[];
}) {
  const t = useTranslations("portal.fees");
  return (
    <Panel title={t("payments")}>
      {payments.length === 0 ? (
        <PanelEmpty>{t("noPayments")}</PanelEmpty>
      ) : (
        <PaymentList payments={payments} yearId={yearId} />
      )}
    </Panel>
  );
}
