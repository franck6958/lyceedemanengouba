import { getFormatter, getTranslations } from "next-intl/server";
import { PortalEmpty } from "@/components/portal-empty";
import { FINANCE_ROLES, requireFinance } from "@/lib/auth/session";
import { getReminderHistory, getUnpaid } from "@/lib/finance/students";
import { prisma } from "@/lib/prisma";
import { Panel, PanelEmpty } from "../../students/[id]/panel";
import { UnpaidList } from "./unpaid-list";

const HISTORY = 50;

/** Who still owes something, and the reminders sent to the parents. */
export default async function UnpaidPage() {
  const { establishmentId } = await requireFinance(...FINANCE_ROLES);
  const [t, format, year] = await Promise.all([
    getTranslations("intendance"),
    getFormatter(),
    prisma.schoolYear.findFirst({ where: { establishmentId, isCurrent: true } }),
  ]);
  if (!year) return <PortalEmpty message={t("noYear")} />;
  const [{ rows, installments }, classes, history] = await Promise.all([
    getUnpaid(establishmentId, year),
    prisma.class.findMany({
      where: { schoolYearId: year.id },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    getReminderHistory(establishmentId, HISTORY),
  ]);
  const money = (n: number) => `${format.number(n)}\u00a0FCFA`;

  return (
    <>
      <section className="rounded-2xl border bg-grad-soft p-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {t("pages.unpaid")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("unpaid.hint")}</p>
      </section>
      <UnpaidList rows={rows} classes={classes} installments={installments} />
      <Panel title={t("unpaid.history")}>
        {history.length === 0 ? (
          <PanelEmpty>{t("unpaid.noHistory")}</PanelEmpty>
        ) : (
          <ul className="flex max-h-128 flex-col divide-y overflow-y-auto">
            {history.map((h) => (
              <li
                key={h.id}
                className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3 text-sm first:pt-0"
              >
                <div className="min-w-0">
                  <p className="font-semibold wrap-break-word">{h.student}</p>
                  <p className="text-xs text-muted-foreground">
                    {format.dateTime(h.at, {
                      dateStyle: "long",
                      timeStyle: "short",
                      timeZone: "Africa/Douala",
                    })}{" "}
                    · {h.by ?? t("unpaid.automatic")}
                    {h.sent === 0 && (
                      <span className="text-destructive">
                        {" "}
                        · {t("unpaid.notReached")}
                      </span>
                    )}
                  </p>
                </div>
                <p className="font-bold tabular-nums">{money(h.amount)}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
