"use client";

import { useEffect, useMemo } from "react";
import type { KeptCourse } from "@/lib/briefcase/device";

/** Addresses of the pages and the file kept on the device, for as long as the
 *  course is open. */
export function useKeptSources(kept: KeptCourse | null) {
  const pages = kept?.pages;
  const file = kept?.file;
  const urls = useMemo(
    () => (pages ?? []).map((p) => URL.createObjectURL(p)),
    [pages]
  );
  const fileUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(
    () => () => {
      // Later: the same addresses are used again when React runs this twice.
      setTimeout(() => {
        for (const url of [...urls, fileUrl]) if (url) URL.revokeObjectURL(url);
      }, 60_000);
    },
    [urls, fileUrl]
  );
  return { urls, fileUrl };
}
