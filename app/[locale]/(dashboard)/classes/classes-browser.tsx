"use client";

import { type ReactNode, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  BookOpen,
  ChevronRight,
  type LucideIcon,
  Plus,
  School,
} from "lucide-react";
import { LinkPending } from "@/components/link-pending";
import { Pager, SearchField, usePaged } from "@/components/pager";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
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

const ALL = "all";

const SECTION_TONES: Record<SectionOption["code"], string> = {
  FR: "chip-lavender",
  EN: "chip-aqua",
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
  noClass,
}: {
  sections: SectionOption[];
  classes: ClassItem[];
  subjects: SubjectItem[];
  canManage: boolean;
  hasYear: boolean;
  /** Said to a teacher who has no class yet. */
  noClass?: string;
}) {
  const t = useTranslations("classes");
  const tCommon = useTranslations("common");
  const tSections = useTranslations("sections");
  // In the address, so that coming back returns to the same tab.
  const view =
    useSearchParams().get("tab") === "subjects" ? "subjects" : "classes";
  const [query, setQuery] = useState("");
  const [section, setSection] = useState<string>(ALL);
  const [adding, setAdding] = useState(false);

  const words = fold(query).split(/\s+/).filter(Boolean);
  const found = (...texts: (string | null)[]) => {
    const text = fold(texts.join(" "));
    return words.every((w) => text.includes(w));
  };
  const inSection = (item: { section: string }) =>
    section === ALL || item.section === section;
  const foundClasses = classes.filter(
    (c) => inSection(c) && found(c.name, c.level, c.mainTeacher)
  );
  const foundSubjects = subjects.filter(
    (s) => inSection(s) && found(s.name, s.otherName)
  );
  const classPages = usePaged(foundClasses);
  const subjectPages = usePaged(foundSubjects);
  const toFirstPage = () => {
    classPages.toFirstPage();
    subjectPages.toFirstPage();
  };
  const show = (id: typeof view) => {
    setQuery("");
    toFirstPage();
    window.history.replaceState(
      null,
      "",
      id === "subjects" ? "?tab=subjects" : window.location.pathname
    );
  };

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
          <SearchField
            label={t(`search.${view}`)}
            value={query}
            onChange={(value) => {
              setQuery(value);
              toFirstPage();
            }}
            className="min-w-48 md:max-w-xs"
          />
          {sections.length > 1 && (
            <Select
              value={section}
              onValueChange={(value) => {
                setSection(value);
                toFirstPage();
              }}
            >
              <SelectTrigger
                aria-label={t("section")}
                className="w-full data-[size=default]:h-11 sm:w-48"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t("allSections")}</SelectItem>
                {sections.map((s) => (
                  <SelectItem key={s.id} value={s.code}>
                    {tSections(s.code)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {canManage && (view === "subjects" || hasYear) && (
            <Button className="h-11 max-sm:w-full" onClick={() => setAdding(true)}>
              <Plus className="size-4" />
              {t(view === "classes" ? "newClass" : "newSubject")}
            </Button>
          )}
        </div>
      </div>

      {matches.length === 0 && (
        <p
          role="status"
          className="rounded-2xl border bg-card px-6 py-12 text-center text-sm text-muted-foreground shadow-sm"
        >
          {all.length > 0
            ? tCommon("noResults")
            : view === "subjects"
              ? t("noSubjects")
              : hasYear
                ? (noClass ?? t("noClasses"))
                : t("noYear")}
        </p>
      )}

      {matches.length > 0 && (
        <div className="flex flex-col gap-4">
          {view === "classes" ? (
            <ClassesTable classes={classPages.rows} />
          ) : (
            <SubjectsTable subjects={subjectPages.rows} />
          )}
          <Pager {...(view === "classes" ? classPages : subjectPages).pager} />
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

/** The first cell of a row: an icon and the name, with a line under it. */
function NameCell({
  icon: Icon,
  section,
  name,
  detail,
  trailing,
}: {
  icon: LucideIcon;
  section: SectionOption["code"];
  name: string;
  detail: string | null;
  trailing?: ReactNode;
}) {
  return (
    <span className="flex items-center gap-3">
      <span
        aria-hidden
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-xl",
          SECTION_TONES[section]
        )}
      >
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold wrap-break-word">{name}</span>
        {detail && (
          <span className="block text-xs wrap-break-word text-muted-foreground">
            {detail}
          </span>
        )}
      </span>
      {trailing}
    </span>
  );
}

function SectionBadge({ section }: { section: SectionOption["code"] }) {
  const tSections = useTranslations("sections");
  return (
    <Badge className={cn(SECTION_TONES[section], "text-foreground!")}>
      {tSections(section)}
    </Badge>
  );
}

function ClassesTable({ classes }: { classes: ClassItem[] }) {
  const t = useTranslations("classes");
  return (
    <Table className="table-fixed">
      <TableHeader>
        <TableRow>
          <TableHead className="max-md:rounded-e-[0.875rem] md:w-[26%]">
            {t("class")}
          </TableHead>
          <TableHead className="max-md:hidden">{t("section")}</TableHead>
          <TableHead className="max-lg:hidden md:w-[24%]">
            {t("mainTeacher")}
          </TableHead>
          <TableHead className="max-md:hidden">{t("enrolled")}</TableHead>
          <TableHead className="max-md:hidden">{t("tabs.subjects")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {classes.map((c) => (
          <TableRow key={c.id}>
            <TableCell className="p-0 whitespace-normal">
              <Link
                href={`/classes/${c.id}`}
                className="block rounded-xl px-4 py-3 outline-none hover:text-brand-ink focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                <NameCell
                  icon={School}
                  section={c.section}
                  name={c.name}
                  detail={c.level === c.name ? null : c.level}
                  trailing={
                    <span className="text-muted-foreground">
                      <LinkPending>
                        <ChevronRight aria-hidden className="size-4" />
                      </LinkPending>
                    </span>
                  }
                />
                {/* On a phone, the other columns fold under the name. */}
                <span className="mt-2 flex flex-col gap-2 ps-12 md:hidden">
                  <span className="text-xs text-muted-foreground">
                    {c.mainTeacher ?? t("withoutMainTeacher")}
                  </span>
                  <Enrolment item={c} />
                  <span className="flex flex-wrap items-center gap-2">
                    <SectionBadge section={c.section} />
                    <SubjectCount count={c.subjects} />
                  </span>
                </span>
              </Link>
            </TableCell>
            <TableCell className="max-md:hidden">
              <SectionBadge section={c.section} />
            </TableCell>
            <TableCell
              className={cn(
                "whitespace-normal wrap-break-word max-lg:hidden",
                !c.mainTeacher && "text-muted-foreground"
              )}
            >
              {c.mainTeacher ?? "—"}
            </TableCell>
            <TableCell className="whitespace-normal max-md:hidden">
              <Enrolment item={c} />
            </TableCell>
            <TableCell className="max-md:hidden">
              <SubjectCount count={c.subjects} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function SubjectCount({ count }: { count: number }) {
  const t = useTranslations("classes");
  return (
    <span
      className={cn("text-xs", count === 0 && "font-semibold text-warning")}
    >
      {t("subjectCount", { count })}
    </span>
  );
}

/** Pupils in the class, and how full it is when it has a limit. */
function Enrolment({ item: c }: { item: ClassItem }) {
  const t = useTranslations("classes");
  const over = c.capacity > 0 && c.students > c.capacity;
  return (
    <span className="flex max-w-48 flex-col gap-1.5">
      <span
        className={cn(
          "text-xs tabular-nums",
          over && "font-semibold text-warning"
        )}
      >
        {c.capacity > 0
          ? t("places", { count: c.students, capacity: c.capacity })
          : t("studentCount", { count: c.students })}
      </span>
      {c.capacity > 0 && (
        <span
          aria-hidden
          className="h-1.5 overflow-hidden rounded-full bg-muted"
        >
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
  );
}

function SubjectsTable({ subjects }: { subjects: SubjectItem[] }) {
  const t = useTranslations("classes");
  return (
    <Table className="table-fixed">
      <TableHeader>
        <TableRow>
          <TableHead className="md:w-1/2">{t("subject")}</TableHead>
          <TableHead className="max-md:hidden">{t("section")}</TableHead>
          <TableHead className="w-32 md:w-auto">{t("tabs.classes")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {subjects.map((s) => (
          <TableRow key={s.id}>
            <TableCell className="whitespace-normal">
              <NameCell
                icon={BookOpen}
                section={s.section}
                name={s.name}
                detail={
                  fold(s.otherName) === fold(s.name) ? null : s.otherName
                }
              />
              <span className="mt-1.5 block ps-12 md:hidden">
                <SectionBadge section={s.section} />
              </span>
            </TableCell>
            <TableCell className="max-md:hidden">
              <SectionBadge section={s.section} />
            </TableCell>
            <TableCell>
              <Badge variant={s.classes > 0 ? "default" : "secondary"}>
                {t("classCount", { count: s.classes })}
              </Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
