import { getFormatter, getTranslations } from "next-intl/server";
import { CircleCheck, Clock, HandCoins, Wallet } from "lucide-react";
import { Figure } from "@/components/figure";
import { chipTone } from "@/lib/chip-tone";
import type { FeeTotals } from "@/lib/finance/students";

/** The school fees of the year in four numbers, the same for the management
 *  and for the bursar. */
export async function FeeFigures({
  totals: { due, paid, left, late, lateAmount, settled, enrolled },
  arrears = 0,
}: {
  totals: FeeTotals;
  /** Owed for the years before; shown when there is some. */
  arrears?: number;
}) {
  const [t, format] = await Promise.all([getTranslations("fees"), getFormatter()]);
  const money = (n: number) => `${format.number(n)}\u00a0FCFA`;
  const share = t("collectedShare", {
    percent: due > 0 ? Math.min(100, Math.floor((paid / due) * 100)) : 0,
  });

  return (
    <section className="@container">
      <div className="grid gap-3 @xl:grid-cols-2 @6xl:grid-cols-4">
        <Figure
          icon={HandCoins}
          tone={chipTone(1)}
          label={t("collected")}
          value={money(paid)}
          detail={t("ofDue", { amount: money(due) })}
        />
        <Figure
          icon={Wallet}
          tone={chipTone(0)}
          label={t("left")}
          value={money(left)}
          detail={
            arrears > 0
              ? `${share} · ${t("arrears", { amount: money(arrears) })}`
              : share
          }
        />
        <Figure
          icon={Clock}
          tone={late > 0 ? "bg-destructive/10 text-destructive" : chipTone(1)}
          label={t("overdue")}
          value={money(lateAmount)}
          detail={t("studentCount", { count: late })}
        />
        <Figure
          icon={CircleCheck}
          tone={chipTone(2)}
          label={t("settledStudents")}
          value={`${format.number(settled)} / ${format.number(enrolled)}`}
          detail={t("settledHint")}
        />
      </div>
    </section>
  );
}
