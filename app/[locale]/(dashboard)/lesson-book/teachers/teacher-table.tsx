"use client";

import { useFormatter, useTranslations } from "next-intl";
import { initialsOf, RowTile } from "@/components/row-tile";
import { Pager, usePaged } from "@/components/pager";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import type { TeacherBook } from "@/lib/lesson-book/types";

/** Every teacher and where their book stands, one page at a time. */
export function TeacherTable({
  books,
  classId,
  subjectId,
}: {
  books: TeacherBook[];
  /** Filters kept when a book is opened. */
  classId?: string;
  subjectId?: string;
}) {
  const t = useTranslations("lessonBook");
  const format = useFormatter();
  const { rows, pager } = usePaged(books);
  const link = (teacher: string) =>
    `/lesson-book/teachers?${new URLSearchParams({
      ...(classId ? { class: classId } : {}),
      ...(subjectId ? { subject: subjectId } : {}),
      teacher,
    })}`;
  return (
    <>
      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="max-md:rounded-s-[0.875rem]">
              {t("teacher")}
            </TableHead>
            <TableHead className="max-md:hidden">
              {t("teachers.teaches")}
            </TableHead>
            <TableHead className="w-40 max-md:w-28 max-md:rounded-e-[0.875rem]">
              {t("teachers.sessions")}
            </TableHead>
            <TableHead className="w-36 max-md:hidden">
              {t("teachers.last")}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((b) => (
            <TableRow key={b.id} className="relative">
              <TableCell className="whitespace-normal">
                <span className="flex items-center gap-3">
                  <RowTile tone="teal">{initialsOf(b.name)}</RowTile>
                  <span className="min-w-0">
                    <Link
                      href={link(b.id)}
                      className="font-bold wrap-anywhere outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50"
                    >
                      {b.name}
                    </Link>
                    <span className="block text-xs wrap-anywhere text-muted-foreground md:hidden">
                      {b.teaches.join(" · ")}
                    </span>
                  </span>
                </span>
              </TableCell>
              <TableCell className="whitespace-normal max-md:hidden">
                {b.teaches.map((line) => (
                  <span key={line} className="block wrap-anywhere">
                    {line}
                  </span>
                ))}
              </TableCell>
              <TableCell className="whitespace-normal">
                <span className="block font-semibold tabular-nums">
                  {t("teachers.signed", { count: b.signed + b.visaed })}
                </span>
                <span className="block text-xs text-muted-foreground tabular-nums">
                  {t("teachers.visaed", { count: b.visaed })}
                </span>
                {b.late > 0 && (
                    <Badge variant="destructive" className="tabular-nums">
                      {t("teachers.late", { count: b.late })}
                    </Badge>
                  )}
              </TableCell>
              <TableCell className="max-md:hidden">
                {b.lastDate
                  ? format.dateTime(new Date(b.lastDate), {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      timeZone: "UTC",
                    })
                  : "—"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Pager {...pager} />
    </>
  );
}
