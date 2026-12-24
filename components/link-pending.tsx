"use client";

import { useLinkStatus } from "next/link";
import { LoaderCircle } from "lucide-react";

/** Inside a Link: shows a spinner instead of the icon while the page opens. */
export function LinkPending({ children }: { children: React.ReactNode }) {
  const { pending } = useLinkStatus();
  return pending ? (
    <LoaderCircle
      aria-hidden
      // Starts the progress line at the top of the screen.
      data-loading
      className="size-4 shrink-0 animate-spin"
    />
  ) : (
    children
  );
}
