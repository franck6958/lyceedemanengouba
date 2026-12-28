"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronRight, School, Search, UserRound } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { LinkPending } from "@/components/link-pending";
import { Pager, usePaged } from "@/components/pager";
import { Input } from "@/components/ui/input";
import { chipTone } from "@/lib/chip-tone";
import { fold } from "@/lib/fold";
import { cn } from "@/lib/utils";

type Entry = { id: string; name: string; lessons: number };
/** Full rows with one, two or three cards side by side. */
const PER_PAGE = { class: 6, teacher: 12 };

export type ClassGroup = { label: string; classes: Entry[] };

/** Every class and teacher, one tap away from their timetable. */
export function TimetableBrowser({
  groups,
  teachers,
}: {
  groups: ClassGroup[];
  teachers: Entry[];
}) {
  const t = useTranslations("timetable");
  const [view, setView] = useState<"class" | "teacher">("class");
  const [query, setQuery] = useState("");

  const words = fold(query).split(/\s+/).filter(Boolean);
  const matching = (entries: Entry[]) =>
    entries.filter(({ name }) => words.every((w) => fold(name).includes(w)));

  const tabs = [
    {
      id: "class",
      icon: School,
      label: t("byClass"),
      count: groups.reduce((n, g) => n + g.classes.length, 0),
    },
    {
      id: "teacher",
      icon: UserRound,
      label: t("byTeacher"),
      count: teachers.length,
    },
  ] as const;

  const total = tabs.find((tab) => tab.id === view)!.count;
  const shown = (
    view === "class"
      ? groups.map((g) => ({ label: g.label, entries: matching(g.classes) }))
      : [{ label: "", entries: matching(teachers) }]
  ).filter((g) => g.entries.length > 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="grid grid-cols-2 gap-1 rounded-xl border bg-card p-1 shadow-sm">
          {tabs.map(({ id, icon: Icon, label, count }) => (
            <button
              key={id}
              type="button"
              aria-pressed={view === id}
              onClick={() => {
                setView(id);
                setQuery("");
              }}
              className={cn(
                "flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors sm:px-4",
                view === id
                  ? "bg-brand-soft text-brand-ink"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon aria-hidden className="size-4 shrink-0 max-sm:hidden" />
              {label}
              <span className="text-xs font-medium tabular-nums opacity-75">
                {count}
              </span>
            </button>
          ))}
        </div>
        <div className="relative md:w-72">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 start-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={t(view === "class" ? "searchClass" : "searchTeacher")}
            placeholder={t(
              view === "class" ? "searchClass" : "searchTeacher"
            )}
            className="h-11 ps-10"
          />
        </div>
      </div>

      {shown.length === 0 && (
        <p
          role="status"
          className="rounded-2xl border bg-card px-6 py-12 text-center text-sm text-muted-foreground shadow-sm"
        >
          {total > 0
            ? t("noMatch")
            : t(view === "class" ? "noClasses" : "noTeachers")}
        </p>
      )}

      {shown.map(({ label, entries }, g) => (
        <EntryCards
          // Another search starts again at the first page.
          key={`${view} ${label} ${words.join(" ")}`}
          view={view}
          label={label}
          entries={entries}
          tone={chipTone(view === "class" ? g : 2)}
        />
      ))}
    </div>
  );
}

/** The cards of one section, or of the teachers, one page at a time. */
function EntryCards({
  view,
  label,
  entries,
  tone,
}: {
  view: "class" | "teacher";
  label: string;
  entries: Entry[];
  tone: string;
}) {
  const t = useTranslations("timetable");
  const { rows, pager } = usePaged(entries, PER_PAGE[view]);
  const Icon = view === "class" ? School : UserRound;
  return (
    <section className="flex flex-col gap-3">
      {label && <h2 className="text-sm font-bold tracking-tight">{label}</h2>}
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((entry) => (
          <li key={entry.id}>
            <Link
              href={`/timetable/${view}/${entry.id}`}
              className="group flex h-full items-center gap-3 rounded-2xl border bg-card p-4 shadow-sm transition-colors hover:border-brand-ink/40 hover:bg-brand-soft"
            >
              <span
                aria-hidden
                className={cn(
                  "grid size-10 shrink-0 place-items-center rounded-xl",
                  tone
                )}
              >
                <Icon className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold wrap-break-word">
                  {entry.name}
                </span>
                <span className="block text-sm text-muted-foreground">
                  {t("lessonCount", { count: entry.lessons })}
                </span>
              </span>
              <span className="text-muted-foreground group-hover:text-brand-ink">
                <LinkPending>
                  <ChevronRight aria-hidden className="size-4" />
                </LinkPending>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {pager.total > pager.pageSize && (
        <Pager {...pager} label={label || undefined} />
      )}
    </section>
  );
}
