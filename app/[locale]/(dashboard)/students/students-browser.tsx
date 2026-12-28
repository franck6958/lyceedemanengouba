"use client";

import { useMemo, useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  ArrowLeft,
  ChevronRight,
  Pencil,
  School,
  Search,
  Trash2,
  UserRoundX,
} from "lucide-react";
import { Pager, usePaged } from "@/components/pager";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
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
import { StudentPhoto } from "@/components/child-links";
import { LinkPending } from "@/components/link-pending";
import { useAttempt } from "@/components/use-attempt";
import { Link } from "@/i18n/navigation";
import { chipTone } from "@/lib/chip-tone";
import { fold } from "@/lib/fold";
import { cn } from "@/lib/utils";
import { deleteStudent } from "./actions";
import { ClassOptions, StudentDialog } from "./student-dialog";

export type StudentRow = {
  id: string;
  matricule: string;
  firstName: string;
  lastName: string;
  dob: Date | null;
  pob: string | null;
  gender: string | null;
  address: string | null;
  fatherName: string | null;
  motherName: string | null;
  /** Changes with every new photo; null without one. */
  photoVersion: number | null;
  /** Null when the student is not enrolled this year. */
  classId: string | null;
};
/** With the photo this user may see, if any. */
type ListedStudent = StudentRow & { photoUrl: string | null };
export type ClassOption = { id: string; name: string; section: "FR" | "EN" };

const ALL = "all";
/** Full rows with one, two or three classes side by side. */
const CLASSES_PER_PAGE = 6;
/** In place of a class: the students who are not enrolled this year. */
const NOT_ENROLLED = "none";

/** The classes to choose from, then the students of one, or those searched for. */
export function StudentsBrowser({
  students,
  classes,
  canManage,
  noClass,
}: {
  students: ListedStudent[];
  classes: ClassOption[];
  canManage: boolean;
  /** Said to a teacher who has no class yet. */
  noClass?: string;
}) {
  const t = useTranslations("students");
  const tCommon = useTranslations("common");
  const tSections = useTranslations("sections");
  const params = useSearchParams();
  const [query, setQuery] = useState("");

  // In the address, so that coming back from a student returns to the class.
  const asked = params.get("class");
  const classId =
    asked === NOT_ENROLLED || classes.some((c) => c.id === asked) ? asked : null;
  const selected = classes.find((c) => c.id === classId);
  const choose = (id: string | null) => {
    toFirstPage();
    window.history.pushState(
      null,
      "",
      id ? `?class=${id}` : window.location.pathname
    );
  };

  // Not Map.groupBy: phones from before 2024 do not have it.
  const byClass = useMemo(() => {
    const groups = new Map<string, ListedStudent[]>();
    for (const s of students) {
      const key = s.classId ?? NOT_ENROLLED;
      const group = groups.get(key);
      if (group) group.push(s);
      else groups.set(key, [s]);
    }
    return groups;
  }, [students]);
  const notEnrolled = byClass.get(NOT_ENROLLED)?.length ?? 0;
  const classNames = useMemo(
    () => new Map(classes.map((c) => [c.id, c.name])),
    [classes]
  );

  const words = fold(query).split(/\s+/).filter(Boolean);
  const listed = classId ? (byClass.get(classId) ?? []) : students;
  const matches = listed.filter((s) => {
    const text = fold(`${s.lastName} ${s.firstName} ${s.matricule}`);
    return words.every((w) => text.includes(w));
  });
  const browsing = !classId && words.length === 0;

  const { rows: pageItems, toFirstPage, pager } = usePaged(matches);

  // Kept here: coming back from a class returns to the same page of classes.
  const sections = {
    FR: usePaged(classes.filter((c) => c.section === "FR"), CLASSES_PER_PAGE),
    EN: usePaged(classes.filter((c) => c.section === "EN"), CLASSES_PER_PAGE),
  };

  const genders = (id: string) => {
    const own = byClass.get(id) ?? [];
    const girls = own.filter((s) => s.gender === "F").length;
    const boys = own.filter((s) => s.gender === "M").length;
    return girls + boys > 0
      ? `${t("girls", { count: girls })} · ${t("boys", { count: boys })}`
      : null;
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1 sm:max-w-sm">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 start-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            placeholder={t("search")}
            aria-label={t("search")}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              toFirstPage();
            }}
            className="h-11 ps-10"
          />
        </div>
        <Select
          value={classId ?? ALL}
          onValueChange={(value) => choose(value === ALL ? null : value)}
        >
          <SelectTrigger
            aria-label={t("class")}
            className="w-full data-[size=default]:h-11 sm:w-60"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("allClasses")}</SelectItem>
            {notEnrolled > 0 && (
              <SelectItem value={NOT_ENROLLED}>{t("notEnrolled")}</SelectItem>
            )}
            <ClassOptions classes={classes} />
          </SelectContent>
        </Select>
      </div>

      {browsing ? (
        <>
          {notEnrolled > 0 && (
            <button
              type="button"
              onClick={() => choose(NOT_ENROLLED)}
              className="flex items-center gap-3 rounded-2xl border border-warning/40 bg-card p-4 text-start shadow-sm transition-colors hover:bg-brand-soft"
            >
              <span
                aria-hidden
                className="grid size-10 shrink-0 place-items-center rounded-xl bg-warning/10 text-warning"
              >
                <UserRoundX className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{t("notEnrolled")}</span>
                <span className="block text-sm text-muted-foreground">
                  {t("count", { count: notEnrolled })}
                </span>
              </span>
              <ChevronRight
                aria-hidden
                className="size-4 shrink-0 text-muted-foreground"
              />
            </button>
          )}
          {classes.length === 0 && <Empty text={noClass ?? t("noClasses")} />}
          {(["FR", "EN"] as const).map((section, i) => {
            const { rows: own, pager: classPager } = sections[section];
            if (own.length === 0) return null;
            return (
              <section key={section} className="flex flex-col gap-3">
                <h2 className="text-sm font-bold tracking-tight">
                  {tSections(section)}
                </h2>
                <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {own.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => {
                          choose(c.id);
                          window.scrollTo({ top: 0 });
                        }}
                        className="group flex size-full items-center gap-3 rounded-2xl border bg-card p-4 text-start shadow-sm transition-colors hover:border-brand-ink/40 hover:bg-brand-soft"
                      >
                        <span
                          aria-hidden
                          className={cn(
                            "grid size-10 shrink-0 place-items-center rounded-xl",
                            chipTone(i)
                          )}
                        >
                          <School className="size-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold wrap-break-word">
                            {c.name}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {genders(c.id)}
                          </span>
                        </span>
                        <span className="shrink-0 text-end">
                          <span className="block text-lg leading-tight font-bold tabular-nums">
                            {byClass.get(c.id)?.length ?? 0}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {t("title").toLowerCase()}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                {classPager.total > CLASSES_PER_PAGE && (
                  <Pager {...classPager} label={tSections(section)} />
                )}
              </section>
            );
          })}
        </>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col items-start gap-1">
            {classId && (
              <button
                type="button"
                onClick={() => choose(null)}
                className="inline-flex min-h-8 items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                <ArrowLeft aria-hidden className="size-4" />
                {t("allClasses")}
              </button>
            )}
            <h2 className="text-xl font-bold tracking-tight">
              {selected?.name ?? t(classId ? "notEnrolled" : "results")}
            </h2>
            <p role="status" className="text-sm text-muted-foreground">
              {t("count", { count: matches.length })}
              {classId &&
                words.length === 0 &&
                genders(classId) &&
                ` · ${genders(classId)}`}
            </p>
          </div>
          {matches.length === 0 ? (
            <Empty text={tCommon("noResults")} />
          ) : (
            <StudentList
              students={pageItems}
              classes={classes}
              classOf={(s) =>
                classId
                  ? null
                  : ((s.classId && classNames.get(s.classId)) ??
                    t("notEnrolled"))
              }
              canManage={canManage}
            />
          )}
          {matches.length > 0 && <Pager {...pager} />}
        </div>
      )}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <p className="rounded-2xl border bg-card px-6 py-12 text-center text-sm text-muted-foreground shadow-sm">
      {text}
    </p>
  );
}

function StudentList({
  students,
  classes,
  classOf,
  canManage,
}: {
  students: ListedStudent[];
  classes: ClassOption[];
  classOf: (student: StudentRow) => string | null;
  canManage: boolean;
}) {
  const t = useTranslations("students");
  const tCommon = useTranslations("common");
  const tColumns = useTranslations("columns");
  const format = useFormatter();
  const withClass = students.some((s) => classOf(s));
  const confirm = useConfirm();
  const [editing, setEditing] = useState<StudentRow | null>(null);
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();

  const remove = async (student: StudentRow) => {
    const ok = await confirm({
      title: t("deleteTitle", {
        name: `${student.lastName} ${student.firstName}`,
      }),
      description: t("deleteText"),
      confirmLabel: tCommon("delete"),
      destructive: true,
    });
    if (!ok) return;
    startTransition(async () => {
      const result = await attempt(deleteStudent(student.id));
      if (result === null) return;
      if (result?.error) {
        toast.error(
          t(result.error === "has_payments" ? "hasPayments" : "actionError")
        );
      } else toast.success(t("deleted"));
    });
  };

  return (
    <>
      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className={canManage ? undefined : "max-md:rounded-e-[0.875rem]"}>
              {tColumns("student")}
            </TableHead>
            <TableHead className="w-48 max-md:hidden">{t("dob")}</TableHead>
            {withClass && (
              <TableHead className="w-52 max-md:hidden">{t("class")}</TableHead>
            )}
            {canManage && (
              <TableHead className="w-28 text-end max-md:w-24 max-md:ps-0">
                {tCommon("actions")}
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {students.map((s) => {
            const name = `${s.lastName} ${s.firstName}`;
            const className = classOf(s);
            const born =
              s.dob &&
              format.dateTime(s.dob, {
                dateStyle: "long",
                // Calendar dates are stored at midnight UTC.
                timeZone: "UTC",
              });
            return (
              <TableRow key={s.id} className="relative">
                <TableCell className="whitespace-normal">
                  <Link
                    href={`/students/${s.id}`}
                    className="flex items-center gap-3 outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50"
                  >
                    {s.photoUrl ? (
                      <StudentPhoto
                        src={s.photoUrl}
                        className="size-10 rounded-full"
                      />
                    ) : (
                      <span
                        aria-hidden
                        className={cn(
                          "grid size-10 shrink-0 place-items-center rounded-full text-xs font-bold",
                          s.gender === "M" ? "chip-aqua" : "chip-lavender"
                        )}
                      >
                        {`${s.lastName.charAt(0)}${s.firstName.charAt(0)}`.toUpperCase()}
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold wrap-break-word">
                        {name}
                      </span>
                      <span className="block text-xs break-all text-muted-foreground">
                        {s.matricule}
                      </span>
                      {/* On a phone, the other columns fold under the name. */}
                      {born && (
                        <span className="block text-xs text-muted-foreground md:hidden">
                          {born}
                        </span>
                      )}
                      {className && (
                        <Badge variant="secondary" className="mt-1 md:hidden">
                          {className}
                        </Badge>
                      )}
                    </span>
                    <span
                      className={cn(
                        "text-muted-foreground",
                        canManage && "max-sm:hidden"
                      )}
                    >
                      <LinkPending>
                        <ChevronRight aria-hidden className="size-4" />
                      </LinkPending>
                    </span>
                  </Link>
                </TableCell>
                <TableCell className="max-md:hidden">{born || "—"}</TableCell>
                {withClass && (
                  <TableCell className="whitespace-normal max-md:hidden">
                    <Badge
                      variant="secondary"
                      className="shrink whitespace-normal"
                    >
                      {className}
                    </Badge>
                  </TableCell>
                )}
                {canManage && (
                  <TableCell className="text-end max-md:px-1">
                    {/* Above the link that covers the row. */}
                    <span className="relative z-10 inline-flex">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`${tCommon("edit")} : ${name}`}
                        onClick={() => setEditing(s)}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`${tCommon("delete")} : ${name}`}
                        disabled={isPending}
                        onClick={() => remove(s)}
                        className="text-destructive hover:text-destructive"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </span>
                  </TableCell>
                )}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {editing && (
        <StudentDialog
          key={editing.id}
          student={editing}
          classes={classes}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
