import { useFormatter, useTranslations } from "next-intl";
import { type ContentKey, changedFields } from "@/lib/lesson-book/content";
import { STEP_KINDS } from "@/lib/lesson-book/rules";
import type { SessionValues } from "@/lib/validation/lesson-book";

const TEXTS = [
  "context",
  "expectedAction",
  "resources",
  "lesson",
  "steps",
  "materials",
  "homework",
  "dueDate",
  "observations",
  "remediation",
] as const satisfies readonly ContentKey[];

const useDay = () => {
  const format = useFormatter();
  return (date: string) =>
    date
      ? format.dateTime(new Date(date), {
          weekday: "long",
          day: "numeric",
          month: "long",
          timeZone: "UTC",
        })
      : "—";
};

/** What was written in a session; empty fields are left out. */
export function SessionContent({ values }: { values: SessionValues }) {
  const t = useTranslations("lessonBook");
  const day = useDay();
  return (
    <dl className="flex flex-col gap-4">
      {TEXTS.map((key) => {
        if (key === "steps") {
          const steps = STEP_KINDS.filter((s) => values.steps[s]);
          if (steps.length === 0) return null;
          return (
            <div key={key}>
              <dt className="font-semibold">{t("fields.steps")}</dt>
              <dd>
                <ol className="mt-1 flex flex-col gap-3 border-l-2 pl-4">
                  {steps.map((s) => (
                    <li key={s}>
                      <p className="text-sm font-semibold text-muted-foreground">
                        {t(`steps.${s}`)}
                      </p>
                      <p className="break-words whitespace-pre-line">
                        {values.steps[s]}
                      </p>
                    </li>
                  ))}
                </ol>
              </dd>
            </div>
          );
        }
        if (!values[key]) return null;
        return (
          <div key={key}>
            <dt className="font-semibold">{t(`fields.${key}`)}</dt>
            <dd className="mt-0.5 break-words whitespace-pre-line">
              {key === "dueDate" ? day(values[key]) : values[key]}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/** Two versions, field by field: only what differs. */
export function Differences({
  before,
  after,
  labels,
}: {
  before: SessionValues;
  after: SessionValues;
  labels: [string, string];
}) {
  const t = useTranslations("lessonBook");
  const day = useDay();
  const show = (v: SessionValues, key: ContentKey): string => {
    const value = v[key];
    if (key === "steps") {
      return (
        STEP_KINDS.filter((s) => v.steps[s])
          .map((s) => `${t(`steps.${s}`)} : ${v.steps[s]}`)
          .join("\n") || "—"
      );
    }
    if (key === "kind") return t(`kinds.${v.kind}`);
    if (key === "date" || key === "dueDate") return day(v[key]);
    if (typeof value === "boolean") return t(value ? "yes" : "no");
    if (key === "sequenceId" || key === "syllabusLessonId") {
      return value ? t("otherChoice") : "—";
    }
    return value === null || value === "" ? "—" : String(value);
  };
  const keys = changedFields(before, after);
  if (keys.length === 0) return <p>{t("noDifference")}</p>;
  return (
    <div className="flex flex-col gap-3">
      {keys.map((key) => (
        <div key={key} className="rounded-lg border p-3">
          <p className="font-semibold">{t(`fields.${key}`)}</p>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {[before, after].map((v, i) => (
              <div key={i} className="min-w-0">
                <p className="text-sm font-semibold text-muted-foreground">
                  {labels[i]}
                </p>
                <p className="break-words whitespace-pre-line">{show(v, key)}</p>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
