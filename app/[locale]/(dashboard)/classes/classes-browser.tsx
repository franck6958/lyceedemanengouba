"use client";

import { type ReactNode, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { BookOpen, ChevronRight, Plus, School, Search } from "lucide-react";
import { LinkPending } from "@/components/link-pending";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { chipTone } from "@/lib/chip-tone";
import { fold } from "@/lib/fold";
import { cn } from "@/lib/utils";
import { ClassDialog, SubjectDialog, type SectionOption } from "./dialogs";

type ClassItem = {
  id: string;
  name: string;
  level: string;
  /** 0 when the school has set no limit. */
  capacity: number;
  section: SectionOption["code"];
  mainTeacher: string | null;
  students: number;
  subjects: number;
};
type SubjectItem = {
  id: string;
  name: string;
  /** The name in the other language of the school. */
  otherName: string;
  section: SectionOption["code"];
  /** How many of this year's classes have it. */
  classes: number;
};

const TABS = [
  { id: "classes", icon: School },
  { id: "subjects", icon: BookOpen },
] as const;

/** This year's classes, and the subjects taught in each section. */
export function ClassesBrowser({
  sections,
  classes,
  subjects,
  canManage,
  hasYear,
}: {
  sections: SectionOption[];
  classes: ClassItem[];
  subjects: SubjectItem[];
  canManage: boolean;
  hasYear: boolean;
}) {
  const t = useTranslations("classes");
  const tCommon = useTranslations("common");
  // In the address, so that coming back returns to the same tab.
  const view =
    useSearchParams().get("tab") === "subjects" ? "subjects" : "classes";
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);

  const show = (id: typeof view) => {
    setQuery("");
    window.history.replaceState(
      null,
      "",
      id === "subjects" ? "?tab=subjects" : window.location.pathname
    );
  };

  const words = fold(query).split(/\s+/).filter(Boolean);
  const found = (...texts: (string | null)[]) => {
    const text = fold(texts.join(" "));
    return words.every((w) => text.includes(w));
  };
  const foundClasses = classes.filter((c) =>
    found(c.name, c.level, c.mainTeacher)
  );
  const foundSubjects = subjects.filter((s) => found(s.name, s.otherName));
  const all = view === "classes" ? classes : subjects;
  const matches = view === "classes" ? foundClasses : foundSubjects;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid grid-cols-2 gap-1 rounded-xl border bg-card p-1 shadow-sm max-sm:w-full">
          {TABS.map(({ id, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={view === id}
              onClick={() => show(id)}
              className={cn(
                "flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors",
                view === id
                  ? "bg-brand-soft text-brand-ink"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon aria-hidden className="size-4 shrink-0" />
              {t(`tabs.${id}`)}
            </button>
          ))}
        </div>
        <div className="flex flex-1 flex-wrap items-center gap-3 sm:justify-end">
          <div className="relative min-w-48 flex-1 sm:max-w-xs">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              placeholder={t(`search.${view}`)}
              aria-label={t(`search.${view}`)}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-11 pl-10"
            />
          </div>
          {canManage && (view === "subjects" || hasYear) && (
            <Button className="max-sm:w-full" onClick={() => setAdding(true)}>
              <Plus className="size-4" />
              {t(view === "classes" ? "newClass" : "newSubject")}
            </Button>
          )}
        </div>
      </div>

      <p role="status" className="sr-only">
        {words.length > 0 && tCommon("results", { count: matches.length })}
      </p>

      {matches.length === 0 && (
        <p className="rounded-2xl border bg-card px-6 py-12 text-center text-sm text-muted-foreground shadow-sm">
          {all.length > 0
            ? tCommon("noResults")
            : view === "subjects"
              ? t("noSubjects")
              : t(hasYear ? "noClasses" : "noYear")}
        </p>
      )}

      {view === "classes" ? (
        <Sections items={foundClasses}>
          {(own, tone) => (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {own.map((c) => (
                <li key={c.id}>
                  <ClassCard item={c} tone={tone} />
                </li>
              ))}
            </ul>
          )}
        </Sections>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Sections items={foundSubjects}>
            {(own) => (
              <ul className="divide-y rounded-2xl border bg-card shadow-sm">
                {own.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between gap-4 px-5 py-3.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold wrap-break-word">
                        {s.name}
                      </p>
                      {fold(s.otherName) !== fold(s.name) && (
                        <p className="text-xs wrap-break-word text-muted-foreground">
                          {s.otherName}
                        </p>
                      )}
                    </div>
                    <Badge
                      variant={s.classes > 0 ? "default" : "secondary"}
                      className="px-3 py-1"
                    >
                      {t("classCount", { count: s.classes })}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Sections>
        </div>
      )}

      {adding &&
        (view === "classes" ? (
          <ClassDialog sections={sections} onClose={() => setAdding(false)} />
        ) : (
          <SubjectDialog sections={sections} onClose={() => setAdding(false)} />
        ))}
    </div>
  );
}

/** The items under the name of their section, when it has any. */
function Sections<T extends { section: SectionOption["code"] }>({
  items,
  children,
}: {
  items: T[];
  children: (own: T[], tone: string) => ReactNode;
}) {
  const tSections = useTranslations("sections");
  return (["FR", "EN"] as const).map((section, i) => {
    const own = items.filter((item) => item.section === section);
    return (
      own.length > 0 && (
        <section key={section} className="flex min-w-0 flex-col gap-3">
          <h2 className="flex items-baseline gap-2 text-sm font-bold tracking-tight">
            {tSections(section)}
            <span className="font-medium text-muted-foreground tabular-nums">
              {own.length}
            </span>
          </h2>
          {children(own, chipTone(i))}
        </section>
      )
    );
  });
}

function ClassCard({ item: c, tone }: { item: ClassItem; tone: string }) {
  const t = useTranslations("classes");
  const over = c.capacity > 0 && c.students > c.capacity;

  return (
    <Link
      href={`/classes/${c.id}`}
      className="flex h-full flex-col gap-4 rounded-2xl border bg-card p-4 shadow-sm transition-colors hover:border-brand-ink/40 hover:bg-brand-soft"
    >
      <span className="flex items-center gap-3">
        <span
          aria-hidden
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-xl",
            tone
          )}
        >
          <School className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold wrap-break-word">{c.name}</span>
          <span className="block text-xs wrap-break-word text-muted-foreground">
            {c.mainTeacher ?? t("withoutMainTeacher")}
          </span>
        </span>
        <span className="text-muted-foreground">
          <LinkPending>
            <ChevronRight aria-hidden className="size-4" />
          </LinkPending>
        </span>
      </span>

      <span className="mt-auto flex flex-col gap-2">
        <span className="flex items-baseline justify-between gap-3 text-xs">
          <span className={cn(over && "font-semibold text-warning")}>
            {c.capacity > 0
              ? t("places", { count: c.students, capacity: c.capacity })
              : t("studentCount", { count: c.students })}
          </span>
          <span
            className={cn(
              c.subjects > 0
                ? "text-muted-foreground"
                : "font-semibold text-warning"
            )}
          >
            {t("subjectCount", { count: c.subjects })}
          </span>
        </span>
        {c.capacity > 0 && (
          <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-muted">
            <span
              className={cn(
                "block h-full rounded-full",
                over ? "bg-warning" : "bg-primary"
              )}
              style={{
                width: `${Math.min(100, (c.students / c.capacity) * 100)}%`,
              }}
            />
          </span>
        )}
      </span>
    </Link>
  );
}
