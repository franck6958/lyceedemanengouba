import "server-only";
import { schoolToday } from "@/lib/attendance";
import type { Filters, SessionRow } from "./types";

type Query = Record<string, string | string[] | undefined>;
const one = (v: Query[string]) => (typeof v === "string" && v ? v : undefined);

export function filtersOf(query: Query): Filters {
  const sequence = Number(one(query.sequence));
  return {
    classId: one(query.class),
    subjectId: one(query.subject),
    staffId: one(query.teacher),
    sequence:
      Number.isInteger(sequence) && sequence > 0 ? sequence : undefined,
  };
}
export const isDay = (v: unknown): v is string =>
  typeof v === "string" &&
  /^20\d\d-\d\d-\d\d$/.test(v) &&
  !isNaN(Date.parse(v)) &&
  new Date(v).toISOString().startsWith(v);
export const dayOf = (v: Query[string]) => (isDay(v) ? v : schoolToday());

/** The session, or the form to write it. */
export const hrefOf = (r: SessionRow) =>
  r.noteId
    ? `/lesson-book/session/${r.noteId}`
    : `/lesson-book/session/new?${new URLSearchParams({
        class: r.classId,
        subject: r.subjectId,
        date: r.date,
        start: r.startTime,
        end: r.endTime,
      })}`;
