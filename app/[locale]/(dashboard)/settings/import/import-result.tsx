"use client";

import { useTranslations } from "next-intl";
import {
  ArrowRight,
  BookOpenCheck,
  CircleCheckBig,
  FileUp,
  PencilLine,
  TriangleAlert,
  UserCheck,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import { Pager, usePaged } from "@/components/pager";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { ImportEntity } from "@/lib/import-fields";
import type { ImportResult } from "@/lib/import-records";
import { cn } from "@/lib/utils";

/** A line of the file, with what there is to say about it. */
type Line = { row: number; message: string };

const TONES = {
  mint: "chip-mint",
  aqua: "chip-aqua",
  known: "chip-periwinkle",
  fix: "bg-destructive/10 text-destructive",
  check: "bg-warning/10 text-warning",
};

export function ImportResultPanel({
  result,
  invalid,
  entity,
  dataOf,
  explain,
  onRestart,
}: {
  result: ImportResult;
  /** Lines refused before the import: they were never sent. */
  invalid: Line[];
  entity: ImportEntity;
  dataOf: (row: number) => Record<string, string> | undefined;
  explain: (message: string) => string;
  onRestart: () => void;
}) {
  const t = useTranslations("import");
  const isKnown = (line: Line) => line.message.startsWith("duplicate_");
  const known = result.errors.filter(isKnown);
  const toFix = [...invalid, ...result.errors.filter((e) => !isKnown(e))].sort(
    (a, b) => a.row - b.row
  );
  const added = result.created + result.assigned > 0;

  const outcome = toFix.length
    ? { title: added ? "resultPartial" : "resultFailed", text: "resultFixText", icon: PencilLine }
    : added
      ? { title: "resultDone", text: "resultDoneText", icon: CircleCheckBig }
      : { title: "resultKnown", text: "resultKnownText", icon: UserCheck };

  return (
    <section aria-labelledby="import-result" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-4 rounded-2xl border border-primary/30 bg-grad-soft p-5 shadow-sm sm:p-6">
        <span
          aria-hidden
          className="grid size-14 shrink-0 place-items-center rounded-2xl bg-grad-brand text-white shadow-md dark:text-[#140f22]"
        >
          <outcome.icon className="size-7" />
        </span>
        <div role="status" className="min-w-0 flex-1 basis-56">
          <h2 id="import-result" className="text-xl font-bold tracking-tight">
            {t(outcome.title)}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{t(outcome.text)}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="outline" onClick={onRestart}>
            <FileUp />
            {t("anotherFile")}
          </Button>
          <Button asChild>
            <Link href={entity === "students" ? "/students" : "/staff"}>
              {t(entity === "students" ? "seeStudents" : "seeStaff")}
              <ArrowRight />
            </Link>
          </Button>
        </div>
      </div>

      <dl
        className={cn(
          "grid gap-3 sm:gap-4",
          entity === "staff" ? "grid-cols-2 xl:grid-cols-4" : "grid-cols-3"
        )}
      >
        <Count icon={UserPlus} tone={TONES.mint} label={t("created")} value={result.created} />
        {entity === "staff" && (
          <Count icon={BookOpenCheck} tone={TONES.aqua} label={t("assigned")} value={result.assigned} />
        )}
        <Count icon={UserCheck} tone={TONES.known} label={t("known")} value={known.length} />
        <Count icon={PencilLine} tone={TONES.fix} label={t("toFix")} value={toFix.length} />
      </dl>

      <Group icon={PencilLine} tone={TONES.fix} title={t("toFix")} text={t("toFixText")} lines={toFix} dataOf={dataOf} explain={explain} />
      <Group icon={TriangleAlert} tone={TONES.check} title={t("toCheck")} text={t("toCheckText")} lines={result.warnings} dataOf={dataOf} explain={explain} />
      <Group icon={UserCheck} tone={TONES.known} title={t("known")} text={t("knownText")} lines={known} dataOf={dataOf} />
    </section>
  );
}

function Count({
  icon: Icon,
  tone,
  label,
  value,
}: {
  icon: LucideIcon;
  tone: string;
  label: string;
  value: number;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border bg-card p-3 shadow-sm sm:flex-row sm:items-center sm:p-4">
      <span
        aria-hidden
        className={cn(
          "grid size-11 shrink-0 place-items-center rounded-2xl",
          value ? tone : "bg-muted text-muted-foreground"
        )}
      >
        <Icon className="size-5" />
      </span>
      <div className="flex min-w-0 flex-col-reverse">
        <dt className="text-xs text-muted-foreground sm:text-sm">{label}</dt>
        <dd className="text-2xl font-bold tracking-tight tabular-nums">{value}</dd>
      </div>
    </div>
  );
}

/** The lines that share one outcome; nothing at all when there are none. */
function Group({
  icon: Icon,
  tone,
  title,
  text,
  lines,
  dataOf,
  explain,
}: {
  icon: LucideIcon;
  tone: string;
  title: string;
  text: string;
  lines: Line[];
  dataOf: (row: number) => Record<string, string> | undefined;
  /** Left out when the title of the group already says it all. */
  explain?: (message: string) => string;
}) {
  const t = useTranslations("import");
  const paged = usePaged(lines);
  if (!lines.length) return null;

  return (
    <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
      <div className="flex items-start gap-3 border-b p-4 sm:px-5">
        <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-xl", tone)}>
          <Icon className="size-4.5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-bold">{title}</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">{text}</p>
        </div>
        <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-bold text-foreground! tabular-nums", tone.split(" ")[0])}>
          {lines.length}
        </span>
      </div>
      <ul className={cn("grid gap-px bg-border", !explain && "sm:grid-cols-2")}>
        {paged.rows.map((line, i) => {
          const data = dataOf(line.row);
          const name = [data?.lastName, data?.firstName].filter(Boolean).join(" ");
          const details = [data?.matricule, data?.className, data?.position, data?.subjectName];
          return (
            <li key={i} className="flex items-center gap-3 bg-card px-4 py-3 last:odd:col-span-full sm:px-5">
              {line.row > 0 && (
                <span className="w-14 shrink-0 sm:w-20 text-xs font-medium text-muted-foreground tabular-nums">
                  {t("line")} {line.row}
                </span>
              )}
              <div className="min-w-0 flex-1">
                {name && <p className="truncate text-sm font-semibold">{name}</p>}
                <p className={cn("text-sm text-muted-foreground", !explain && "truncate")}>
                  {explain ? explain(line.message) : details.filter(Boolean).join(" · ")}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      {lines.length > paged.pager.pageSize && (
        <div className="border-t p-4 sm:px-5">
          <Pager {...paged.pager} label={title} />
        </div>
      )}
    </div>
  );
}
