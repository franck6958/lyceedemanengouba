import { Trash2 } from "lucide-react";

export type GridLesson = {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  subject: string;
  teacher: string | null;
  room: string | null;
  className?: string;
};

/**
 * Presentational weekly timetable (Monday→Saturday day columns). Plain
 * component usable from both server and client trees; passing `onDelete`
 * (client only) renders a delete control on each lesson.
 */
export function TimetableGrid({
  lessons,
  dayLabels,
  emptyLabel,
  onDelete,
  showClass = false,
}: {
  lessons: GridLesson[];
  dayLabels: string[];
  emptyLabel: string;
  onDelete?: (id: string) => void;
  showClass?: boolean;
}) {
  if (lessons.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        {emptyLabel}
      </p>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      {dayLabels.map((label, i) => {
        const day = i + 1;
        const items = lessons
          .filter((l) => l.dayOfWeek === day)
          .sort((a, b) => a.startTime.localeCompare(b.startTime));
        return (
          <div
            key={day}
            className="flex flex-col gap-2 rounded-2xl border bg-muted/50 p-3"
          >
            <p className="text-sm font-semibold">{label}</p>
            {items.length === 0 ? (
              <p className="text-xs text-muted-foreground">—</p>
            ) : (
              items.map((l) => (
                <div
                  key={l.id}
                  className="rounded-xl border border-l-4 border-l-primary bg-card p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-medium text-muted-foreground">
                      {l.startTime}–{l.endTime}
                    </span>
                    {onDelete && (
                      <button
                        type="button"
                        onClick={() => onDelete(l.id)}
                        aria-label="delete"
                        className="text-muted-foreground transition-colors hover:text-destructive"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="mt-0.5 font-semibold text-foreground">
                    {l.subject}
                  </p>
                  {showClass && l.className && (
                    <p className="text-muted-foreground">{l.className}</p>
                  )}
                  {l.teacher && (
                    <p className="text-muted-foreground">{l.teacher}</p>
                  )}
                  {l.room && (
                    <p className="text-muted-foreground">{l.room}</p>
                  )}
                </div>
              ))
            )}
          </div>
        );
      })}
    </div>
  );
}
