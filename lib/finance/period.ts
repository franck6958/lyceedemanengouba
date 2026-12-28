import { z } from "zod";
import { schoolToday } from "@/lib/attendance";
import { addMonths } from "@/lib/month";
import type { Period } from "./book";

const dayOf = (value: unknown) => {
  const parsed = z.iso.date().safeParse(value);
  return parsed.success && parsed.data >= "2000" && parsed.data < "2100"
    ? parsed.data
    : null;
};

/** A whole month, from "2026-12". */
export function monthPeriod(month: string): Period {
  const next = new Date(`${addMonths(month, 1)}-01`);
  next.setUTCDate(0);
  return { from: `${month}-01`, to: next.toISOString().slice(0, 10) };
}

/** The period of an address; this month when it has none that makes sense. */
export function readPeriod(params: Record<string, unknown>): Period {
  const from = dayOf(params.from);
  const to = dayOf(params.to);
  if (!from || !to) return monthPeriod(schoolToday().slice(0, 7));
  return from <= to ? { from, to } : { from: to, to: from };
}
