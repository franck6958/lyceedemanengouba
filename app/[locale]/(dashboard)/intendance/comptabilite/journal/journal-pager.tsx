"use client";

import { Pager } from "@/components/pager";
import { usePathname, useRouter } from "@/i18n/navigation";
import type { Period } from "@/lib/finance/book";

export function JournalPager({
  page,
  total,
  pageSize,
  period: { from, to },
}: {
  page: number;
  total: number;
  pageSize: number;
  period: Period;
}) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <Pager
      page={page}
      total={total}
      pageSize={pageSize}
      onChange={(next) =>
        router.replace(`${pathname}?from=${from}&to=${to}&page=${next}`, {
          scroll: false,
        })
      }
    />
  );
}
