"use client";

import { useTranslations } from "next-intl";
import { RowBar } from "@/components/row-tile";
import { Badge } from "@/components/ui/badge";
import { Pager, usePaged } from "@/components/pager";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import type { ProgressLine } from "@/lib/lesson-book/types";

const percent = (rate: number | null) =>
  rate === null ? "—" : `${Math.round(rate * 100)} %`;

/** The rates of each class and subject, one page at a time. */
export function ProgressTable({
  lines,
  threshold,
  sequence,
}: {
  lines: ProgressLine[];
  /** Lessons behind before the count turns red. */
  threshold: number;
  sequence?: number;
}) {
  const t = useTranslations("lessonBook");
  const { rows, pager } = usePaged(lines);
  const link = (l: ProgressLine) =>
    `/lesson-book/progress?${new URLSearchParams({
      class: l.classId,
      subject: l.subjectId,
      ...(sequence ? { sequence: String(sequence) } : {}),
    })}`;
  return (
    <>
      <div className="max-md:hidden">
        <Table>
          <TableHeader>
            <TableRow>
              {[
                t("class"),
                t("subject"),
                t("rates.hours"),
                t("rates.program"),
                t("rates.practicals"),
                t("rates.attendance"),
                t("lateShort"),
              ].map((h, i) => (
                <TableHead key={h} className={i > 1 ? "text-end" : ""}>
                  {h}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((l) => (
              <TableRow
                key={`${l.classId}:${l.subjectId}`}
                className="relative"
              >
                <TableCell>
                  <Badge className="py-1">{l.className}</Badge>
                </TableCell>
                <TableCell className="whitespace-normal">
                  <Link
                    href={link(l)}
                    className="font-semibold outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50"
                  >
                    {l.subject}
                  </Link>
                  <span className="block text-xs text-muted-foreground">
                    {l.teachers.join(", ")}
                  </span>
                </TableCell>
                {(["hours", "program", "practicals", "attendance"] as const).map(
                  (k) => (
                    <TableCell key={k} className="text-end font-semibold tabular-nums">
                      {percent(l.rates[k].rate)}
                      {l.rates[k].rate !== null && (
                        <span className="mt-1 ms-auto block w-16">
                          <RowBar percent={(l.rates[k].rate ?? 0) * 100} />
                        </span>
                      )}
                    </TableCell>
                  )
                )}
                <TableCell className="text-end tabular-nums">
                  {l.rates.behind >= threshold ? (
                    <span className="rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-semibold text-destructive">
                      {l.rates.behind}
                    </span>
                  ) : (
                    l.rates.behind
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul className="flex flex-col gap-3 md:hidden">
        {rows.map((l) => (
          <li key={`${l.classId}:${l.subjectId}`}>
            <Link
              href={link(l)}
              className="block rounded-2xl border bg-card shadow-sm p-4"
            >
              <span className="block font-bold">
                {l.className} · {l.subject}
              </span>
              <span className="block text-sm text-muted-foreground">
                {l.teachers.join(", ")}
              </span>
              <span className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1">
                {(["hours", "program", "practicals", "attendance"] as const).map(
                  (k) => (
                    <span key={k} className="flex flex-col">
                      <span className="text-sm">{t(`rates.${k}`)}</span>
                      <strong className="tabular-nums">
                        {percent(l.rates[k].rate)}
                      </strong>
                    </span>
                  )
                )}
              </span>
              {l.rates.behind >= threshold && (
                <span className="mt-2 inline-block rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-semibold text-destructive">
                  {t("behind", { count: l.rates.behind })}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
      <Pager {...pager} />
    </>
  );
}
