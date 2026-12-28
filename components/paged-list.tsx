"use client";

import type { ReactNode } from "react";
import { Pager, usePaged } from "@/components/pager";
import { Table, TableBody } from "@/components/ui/table";

/** A long list written by the server, one page at a time. */
export function PagedList({
  items,
  pageSize,
  label,
  className,
}: {
  /** One <li> each, with its key. */
  items: ReactNode[];
  pageSize?: number;
  /** Tells apart the pages of two lists on the same screen. */
  label?: string;
  className?: string;
}) {
  const { rows, pager } = usePaged(items, pageSize);
  return (
    <>
      <ul className={className}>{rows}</ul>
      {pager.total > pager.pageSize && <Pager {...pager} label={label} />}
    </>
  );
}

/** The same for the rows of a table. */
export function PagedTable({
  header,
  rows,
  pageSize,
  label,
  className,
}: {
  header: ReactNode;
  /** One <TableRow> each, with its key. */
  rows: ReactNode[];
  pageSize?: number;
  label?: string;
  className?: string;
}) {
  const { rows: shown, pager } = usePaged(rows, pageSize);
  return (
    <>
      <Table className={className}>
        {header}
        <TableBody>{shown}</TableBody>
      </Table>
      {pager.total > pager.pageSize && <Pager {...pager} label={label} />}
    </>
  );
}
