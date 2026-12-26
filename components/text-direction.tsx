"use client";

import { Direction } from "radix-ui";

/** Menus, tabs and lists follow the arrow keys of the reading direction. */
export function TextDirection({
  dir,
  children,
}: {
  dir: "ltr" | "rtl";
  children: React.ReactNode;
}) {
  return <Direction.Provider dir={dir}>{children}</Direction.Provider>;
}
