import { getTranslations } from "next-intl/server";
import { CalendarX2, LifeBuoy, TrendingDown } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getStudentAlerts } from "@/lib/student-alerts";
import { HandleAlertButton } from "./handle-alert-button";

/** Students in difficulty in the given classes; nothing when there is none. */
export async function StudentAlerts({ classIds }: { classIds: string[] }) {
  const [t, alerts] = await Promise.all([
    getTranslations("studentAlerts"),
    getStudentAlerts(classIds),
  ]);
  if (alerts.length === 0) return null;
  const severalClasses = new Set(alerts.map((a) => a.className)).size > 1;

  return (
    <section
      aria-labelledby="student-alerts"
      className="overflow-hidden rounded-2xl border bg-card shadow-sm"
    >
      <div className="flex items-start gap-3 border-b px-5 py-4">
        <LifeBuoy aria-hidden className="mt-0.5 size-5 shrink-0 text-warning" />
        <div>
          <h2 id="student-alerts" className="font-bold tracking-tight">
            {t("title", { count: alerts.length })}
          </h2>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
      </div>
      <ul className="max-h-96 divide-y overflow-y-auto">
        {alerts.map((a) => {
          const Icon = a.kind === "grades" ? TrendingDown : CalendarX2;
          return (
            <li
              key={a.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3"
            >
              <span className="flex min-w-0 flex-1 basis-56 items-center gap-3">
                <Icon aria-hidden className="size-5 shrink-0 text-warning" />
                <span className="min-w-0 text-sm">
                  <Link
                    href={
                      a.kind === "absences"
                        ? `/students/${a.studentId}?tab=life`
                        : `/students/${a.studentId}`
                    }
                    className="font-bold underline-offset-4 hover:underline"
                  >
                    {a.name}
                  </Link>
                  <span className="block text-muted-foreground">
                    {severalClasses && `${a.className} · `}
                    {t(`reasons.${a.kind}`, {
                      before: a.before ?? 0,
                      after: a.after ?? 0,
                      days: a.days ?? 0,
                    })}
                  </span>
                </span>
              </span>
              <HandleAlertButton id={a.id} name={a.name} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
