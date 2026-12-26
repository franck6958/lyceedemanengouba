"use client";

import type { ComponentProps } from "react";
import { Pager, usePaged } from "@/components/pager";
import { SessionList } from "./session-list";

/** A long list of sessions, one page at a time. */
export function PagedSessions({
  rows,
  hrefs,
  label,
  ...list
}: ComponentProps<typeof SessionList> & { label: string }) {
  const items = rows.map((row, i) => ({ row, href: hrefs[i] }));
  const { rows: shown, pager } = usePaged(items);
  return (
    <>
      <SessionList
        rows={shown.map((s) => s.row)}
        hrefs={shown.map((s) => s.href)}
        {...list}
      />
      <Pager {...pager} label={label} />
    </>
  );
}
