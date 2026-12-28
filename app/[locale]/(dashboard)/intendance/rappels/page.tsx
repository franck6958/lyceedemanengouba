import { getFormatter, getTranslations } from "next-intl/server";
import { PortalEmpty } from "@/components/portal-empty";
import { FINANCE_ROLES, requireFinance } from "@/lib/auth/session";
import { getNoticeHistory, getNoticeStudents } from "@/lib/finance/notices";
import { prisma } from "@/lib/prisma";
import { Panel, PanelEmpty } from "../../students/[id]/panel";
import { NoticeForm } from "./notice-form";

const HISTORY = 30;

/** Free messages to the parents of chosen pupils: contests, payments... */
export default async function NoticesPage() {
  const { establishmentId } = await requireFinance(...FINANCE_ROLES);
  const [t, format, year] = await Promise.all([
    getTranslations("intendance"),
    getFormatter(),
    prisma.schoolYear.findFirst({
      where: { establishmentId, isCurrent: true },
      select: { id: true },
    }),
  ]);
  if (!year) return <PortalEmpty message={t("noYear")} />;
  const [students, classes, history] = await Promise.all([
    getNoticeStudents(establishmentId, year.id),
    prisma.class.findMany({
      where: { schoolYearId: year.id },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    getNoticeHistory(establishmentId, HISTORY),
  ]);

  return (
    <>
      <section className="rounded-2xl border bg-grad-soft p-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {t("notices.title")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("notices.hint")}</p>
      </section>
      <NoticeForm students={students} classes={classes} />
      <Panel title={t("notices.history")}>
        {history.length === 0 ? (
          <PanelEmpty>{t("notices.noHistory")}</PanelEmpty>
        ) : (
          <ul className="flex max-h-128 flex-col divide-y overflow-y-auto">
            {history.map((h) => (
              <li
                key={h.batch}
                className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3 text-sm first:pt-0"
              >
                <div className="min-w-0">
                  <p className="font-semibold wrap-break-word">{h.subject}</p>
                  <p className="text-xs text-muted-foreground">
                    {format.dateTime(h.at, {
                      dateStyle: "long",
                      timeStyle: "short",
                      timeZone: "Africa/Douala",
                    })}
                    {h.by && ` · ${h.by}`}
                  </p>
                </div>
                <p className="tabular-nums text-muted-foreground">
                  {t("notices.reached", { reached: h.reached, total: h.total })}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
