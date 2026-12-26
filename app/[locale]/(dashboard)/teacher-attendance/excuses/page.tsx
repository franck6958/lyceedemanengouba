import { CheckCheck } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { Panel } from "@/components/lesson-book/ui";
import { ExcuseCard } from "@/components/teacher-attendance/excuse-card";
import { requireRole } from "@/lib/auth/session";
import {
  getAnsweredExcuses,
  getPendingExcuses,
} from "@/lib/teacher-attendance/queries";
import { DECIDERS } from "@/lib/teacher-attendance/rules";
import { Answer } from "./answer";

export default async function ExcusesPage() {
  const profile = await requireRole(...DECIDERS);
  const locale = await getLocale();
  const [t, pending, answered] = await Promise.all([
    getTranslations("teacherAttendance.excuses"),
    getPendingExcuses(profile, locale),
    getAnsweredExcuses(profile, locale),
  ]);
  return (
    <>
      {pending.length === 0 ? (
        <EmptyState icon={CheckCheck} title={t("none")} text={t("noneText")} />
      ) : (
        <Panel title={t("pending")}>
          <ul className="-my-5 divide-y">
            {pending.map((e) => (
              <li key={e.id} className="py-5">
                <ExcuseCard excuse={e} named>
                  {e.own ? (
                    <p className="font-semibold">{t("own")}</p>
                  ) : (
                    <Answer id={e.id} name={e.teacher} />
                  )}
                </ExcuseCard>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {answered.length > 0 && (
        <Panel title={t("answered")}>
          <ul className="-my-5 divide-y">
            {answered.map((e) => (
              <li key={e.id} className="py-5">
                <ExcuseCard excuse={e} named />
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}
