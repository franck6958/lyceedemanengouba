import { useFormatter, useTranslations } from "next-intl";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import type { SessionRow } from "@/lib/lesson-book/types";
import { StateBadge } from "./ui";

/** Sessions in the site's own table; a phone keeps the first and last columns. */
export function SessionList({
  rows,
  hrefs,
  showDate = false,
  showTeacher = false,
}: {
  rows: SessionRow[];
  /** Null where there is nothing to open. */
  hrefs: (string | null)[];
  showDate?: boolean;
  showTeacher?: boolean;
}) {
  const t = useTranslations("lessonBook");
  const format = useFormatter();
  const when = (r: SessionRow) => (
    <>
      {showDate && (
        <span className="block font-semibold">
          {format.dateTime(new Date(r.date), {
            weekday: "short",
            day: "numeric",
            month: "short",
            timeZone: "UTC",
          })}
        </span>
      )}
      <span className={showDate ? "text-muted-foreground" : "font-semibold"}>
        {r.startTime || "—"}
        {r.endTime && ` – ${r.endTime}`}
      </span>
    </>
  );
  const content = (r: SessionRow) => (
    <>
      {(r.title || r.lesson) && (
        <span className="line-clamp-2 wrap-anywhere">{r.title ?? r.lesson}</span>
      )}
      {r.homework && r.dueDate && (
        <span className="line-clamp-1 text-xs text-muted-foreground">
          {t("homeworkFor", {
            date: format.dateTime(new Date(r.dueDate), {
              day: "numeric",
              month: "long",
              timeZone: "UTC",
            }),
          })}{" "}
          {r.homework}
        </span>
      )}
      {r.returned && (
        <span className="mt-1 block text-xs font-semibold wrap-anywhere text-destructive">
          {t("returnedBecause", { remark: r.returned })}
        </span>
      )}
    </>
  );
  return (
    <Table className="table-fixed">
      <TableHeader>
        <TableRow>
          <TableHead className="w-36 max-md:hidden">{t("columns.when")}</TableHead>
          <TableHead className="max-md:rounded-s-[0.875rem] md:w-[32%]">
            {t("columns.lesson")}
          </TableHead>
          <TableHead className="max-md:hidden">{t("columns.content")}</TableHead>
          <TableHead className="w-32">{t("columns.state")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r, i) => {
          const href = hrefs[i];
          const name = `${r.className} · ${r.subject}`;
          return (
            <TableRow key={`${r.key}:${r.startTime}`} className="relative">
              <TableCell className="tabular-nums max-md:hidden">
                {when(r)}
              </TableCell>
              <TableCell className="whitespace-normal">
                {href ? (
                  // The whole row opens the session.
                  <Link
                    href={href}
                    className="font-bold wrap-anywhere outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50"
                  >
                    {name}
                  </Link>
                ) : (
                  <span className="font-bold wrap-anywhere">{name}</span>
                )}
                {showTeacher && (
                  <span className="block text-xs text-muted-foreground">
                    {r.teacher ?? t("noTeacher")}
                  </span>
                )}
                <span className="mt-1 block md:hidden">
                  <span className="mb-1 block text-xs tabular-nums">
                    {when(r)}
                  </span>
                  {content(r)}
                </span>
              </TableCell>
              <TableCell className="whitespace-normal max-md:hidden">
                {content(r)}
              </TableCell>
              <TableCell>
                <StateBadge state={r.state} />
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
