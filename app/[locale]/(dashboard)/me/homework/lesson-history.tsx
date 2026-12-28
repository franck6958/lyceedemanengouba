"use client";

import { LessonCard } from "@/components/lesson-entry";
import { Pager, usePaged } from "@/components/pager";
import type { LessonEntry } from "@/lib/lesson-book/portal";

const LESSONS_PER_PAGE = 5;

/** The latest lessons under their day, a few at a time. */
export function LessonHistory({
  lessons,
  days,
  label,
}: {
  lessons: LessonEntry[];
  /** What to call each date: "Today", "Monday 14 December". */
  days: Record<string, string>;
  label: string;
}) {
  const { rows, pager } = usePaged(lessons, LESSONS_PER_PAGE);
  const dates = [...new Set(rows.map((l) => l.date))];
  return (
    <>
      {dates.map((date) => (
        <div key={date} className="flex flex-col gap-2.5">
          <h3 className="text-sm font-semibold text-muted-foreground first-letter:uppercase">
            {days[date]}
          </h3>
          <ul className="flex flex-col gap-3">
            {rows
              .filter((l) => l.date === date)
              .map((l) => (
                <LessonCard key={l.id} entry={l} />
              ))}
          </ul>
        </div>
      ))}
      {pager.total > LESSONS_PER_PAGE && <Pager {...pager} label={label} />}
    </>
  );
}
