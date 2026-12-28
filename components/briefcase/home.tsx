"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import {
  BriefcaseBusiness,
  ChevronRight,
  CloudDownload,
  CloudOff,
  DoorOpen,
  EllipsisVertical,
  FolderOpen,
  LoaderCircle,
  Lock,
  Pencil,
  Plus,
  Repeat,
  Trash2,
  TriangleAlert,
  Upload,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import {
  chooseCourse,
  deleteCourse,
} from "@/app/[locale]/(dashboard)/briefcase/actions";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Link, useRouter } from "@/i18n/navigation";
import {
  dropCourse,
  flushPages,
  type KeptCourse,
  keepCourse,
  prepareBriefcase,
  useKept,
} from "@/lib/briefcase/device";
import { useClassPlan } from "@/lib/briefcase/class-device";
import { classHref, lessonAt } from "@/lib/briefcase/class-rules";
import { handOver } from "@/lib/briefcase/handoff";
import type { CourseCard, NextLesson } from "@/lib/briefcase/types";
import { useOnline } from "@/lib/lesson-book/device";
import { cn } from "@/lib/utils";
import { ACCEPT } from "./files";
import { BriefcaseTabs } from "./tabs";
import { KindIcon, useExtent } from "./ui";

type Next = { date: string; inDays: number; lessons: NextLesson[] } | null;
const ALL = "all";
const PAST = "past";

export const readingHref = (courseId: string, classId?: string) =>
  `/briefcase/${courseId}${classId ? `?class=${classId}` : ""}`;

export function BriefcaseHome({
  user,
  courses,
  next,
}: {
  user: string;
  courses: CourseCard[];
  next: Next;
}) {
  const t = useTranslations("briefcase");
  const format = useFormatter();
  const [filter, setFilter] = useState(ALL);
  const [choosing, setChoosing] = useState<NextLesson | null>(null);
  const kept = useKept(user);

  const classes = new Map(
    courses.filter((c) => !c.past).flatMap((c) => c.classes.map((k) => [k.id, k.name]))
  );
  const hasPast = courses.some((c) => c.past);
  // The class of the last course may just have been taken off it.
  const chosen =
    filter === ALL || classes.has(filter) || (filter === PAST && hasPast)
      ? filter
      : ALL;
  const shown = courses.filter((c) =>
    chosen === PAST
      ? c.past
      : !c.past && (chosen === ALL || c.classes.some((k) => k.id === chosen))
  );
  const day =
    next &&
    format.dateTime(new Date(next.date), {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    });

  return (
    <div className="flex flex-col gap-6 text-sm">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {t("title")}
          </h1>
          <p className="mt-1 text-muted-foreground">{t("subtitle")}</p>
        </div>
      </section>

      <BriefcaseTabs current="courses" />

      <Now user={user} />

      <DropZone />

      {next && day && (
        <section className="flex flex-col gap-3">
          <Ready user={user} kept={kept} next={next} courses={courses} />
          <h2 className="text-lg font-bold tracking-tight first-letter:uppercase">
            {next.inDays === 0
              ? t("today", { day })
              : next.inDays === 1
                ? t("tomorrow", { day })
                : day}
          </h2>
          <ol className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
            {next.lessons.map((lesson) => (
              <LessonRow
                key={`${lesson.id}`}
                lesson={lesson}
                today={next.inDays === 0}
                onChoose={() => setChoosing(lesson)}
              />
            ))}
          </ol>
        </section>
      )}
      {!next && <Ready user={user} kept={kept} next={null} courses={courses} />}

      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-lg font-bold tracking-tight">{t("allCourses")}</h2>
          <p className="text-muted-foreground">
            {t("courses", { count: shown.length })}
          </p>
        </div>
        {(classes.size > 1 || hasPast) && (
          <div
            role="group"
            aria-label={t("filter")}
            className="-mx-1 flex gap-2 overflow-x-auto px-1 py-1"
          >
            {[
              [ALL, t("allClasses")],
              ...classes,
              ...(hasPast ? [[PAST, t("pastYears")]] : []),
            ].map(([id, name]) => (
              <button
                key={id}
                type="button"
                aria-pressed={chosen === id}
                onClick={() => setFilter(id)}
                className={cn(
                  "min-h-11 shrink-0 rounded-full border px-4 font-semibold outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
                  chosen === id
                    ? "border-brand-ink bg-brand-ink text-card"
                    : "border-input bg-card hover:bg-brand-soft"
                )}
              >
                {name}
              </button>
            ))}
          </div>
        )}
        {shown.length === 0 ? (
          <EmptyState
            icon={BriefcaseBusiness}
            title={t("emptyTitle")}
            text={t("empty")}
          />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
            {shown.map((course) => (
              <Card key={course.id} user={user} kept={kept} course={course} />
            ))}
          </ul>
        )}
      </section>

      {/* Always at hand on a phone, above the menu bar. */}
      <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-10 md:hidden">
        <Button asChild size="lg" className="w-full">
          <Link href="/briefcase/new">
            <Plus aria-hidden />
            {t("add")}
          </Link>
        </Button>
      </div>

      <Chooser
        lesson={choosing}
        courses={courses}
        onClose={() => setChoosing(null)}
      />
    </div>
  );
}

/** The lesson under way: one touch and the teacher is in class. */
function Now({ user }: { user: string }) {
  const t = useTranslations("classroom");
  const plan = useClassPlan(user);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const lesson = plan && lessonAt(plan.lessons, now, plan.earlyMinutes);
  if (!lesson) return null;
  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-grad-soft p-5 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-brand-ink">{t("now")}</p>
        <h2 className="text-lg font-bold wrap-anywhere">
          {lesson.className} · {lesson.subject}
        </h2>
        <p className="text-muted-foreground">
          {[`${lesson.startTime} – ${lesson.endTime}`, lesson.room]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <Button asChild size="lg">
        <Link href={classHref(lesson)}>
          <DoorOpen aria-hidden />
          {t("enter")}
        </Link>
      </Button>
    </section>
  );
}

/** On a computer: files are dropped on the briefcase itself. */
function DropZone() {
  const t = useTranslations("briefcase");
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const add = (files: FileList | null) => {
    if (!files?.length) return;
    handOver([...files]);
    router.push("/briefcase/new");
  };
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        add(e.dataTransfer.files);
      }}
      className={cn(
        "hidden items-center gap-5 rounded-2xl border-2 border-dashed border-primary/60 bg-brand-soft p-6 transition-colors md:flex",
        over && "border-brand-ink bg-primary/20"
      )}
    >
      <Upload aria-hidden className="size-7 shrink-0 text-brand-ink" />
      <div className="min-w-0 flex-1">
        <p className="font-bold">{t("dropTitle")}</p>
        <p className="text-muted-foreground">{t("dropText")}</p>
      </div>
      <Button asChild variant="outline">
        <Link href="/briefcase/new">
          <Plus aria-hidden />
          {t("otherWays")}
        </Link>
      </Button>
      <Button type="button" onClick={() => input.current?.click()}>
        <FolderOpen aria-hidden />
        {t("chooseFiles")}
      </Button>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={ACCEPT}
        onChange={(e) => add(e.target.files)}
      />
    </div>
  );
}

/** Downloads the courses of the next lessons, and says whether they are here. */
function Ready({
  user,
  kept,
  next,
  courses,
}: {
  user: string;
  kept: KeptCourse[] | null;
  next: Next;
  courses: CourseCard[];
}) {
  const t = useTranslations("briefcase");
  const locale = useLocale();
  const online = useOnline();
  const [state, setState] = useState<"working" | "done" | "failed">("working");
  const [attempt, setAttempt] = useState(0);
  const wanted = new Set(
    (next?.lessons ?? []).flatMap((l) => (l.course ? [l.course.id] : []))
  );
  // What decides whether there is something to download.
  const need = JSON.stringify([
    next && { date: next.date, lessons: next.lessons },
    courses.map(({ id, version, lastPage, classes }) => ({
      id,
      version,
      lastPage,
      classes,
    })),
  ]);

  useEffect(() => {
    if (!online) return;
    let stopped = false;
    const work = async () => {
      setState("working");
      try {
        await flushPages(user);
        await prepareBriefcase(user, locale);
        if (!stopped) setState("done");
      } catch (error) {
        console.error(error);
        if (!stopped) setState("failed");
      }
    };
    void work();
    return () => {
      stopped = true;
    };
  }, [online, user, locale, need, attempt]);

  if (wanted.size === 0 || !kept) return null;
  const here = kept.filter((k) => wanted.has(k.course.id)).length;
  const all = here === wanted.size;
  const Icon = all ? CloudDownload : !online ? CloudOff : state === "failed" ? TriangleAlert : LoaderCircle;
  return (
    <div
      role="status"
      className={cn(
        "flex items-center gap-3 rounded-2xl px-4 py-3.5",
        all
          ? "chip-mint text-foreground!"
          : online && state === "working"
            ? "bg-brand-soft"
            : "bg-warning/10"
      )}
    >
      <Icon
        aria-hidden
        className={cn("size-6 shrink-0", Icon === LoaderCircle && "animate-spin")}
      />
      <p className="min-w-0 flex-1">
        {all ? (
          <>
            <strong>{next?.inDays === 0 ? t("readyToday") : t("ready")}</strong>{" "}
            {t("readyText", { count: here })}
          </>
        ) : online && state === "working" ? (
          t("preparing", { done: here, total: wanted.size })
        ) : (
          t("notReady", { count: wanted.size - here })
        )}
      </p>
      {!all && online && state !== "working" && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setAttempt((n) => n + 1)}
        >
          {t("retry")}
        </Button>
      )}
    </div>
  );
}

function LessonRow({
  lesson,
  today,
  onChoose,
}: {
  lesson: NextLesson;
  /** Opens the class mode; another day, only the course. */
  today: boolean;
  onChoose: () => void;
}) {
  const t = useTranslations("briefcase");
  const time = (
    <span className="w-12 shrink-0 font-bold text-brand-ink tabular-nums">
      {lesson.startTime}
    </span>
  );
  const row =
    "flex min-h-16 min-w-0 flex-1 items-center gap-3 px-4 py-3 text-start outline-none hover:bg-brand-soft/60 focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50";
  if (!lesson.course) {
    return (
      <li className="flex">
        <button type="button" onClick={onChoose} className={row}>
          {time}
          <span className="min-w-0 flex-1">
            <span className="block font-bold">
              {lesson.className} · {lesson.subject}
            </span>
            <span className="block text-muted-foreground">{t("noCourse")}</span>
          </span>
          <span className="shrink-0 rounded-full bg-warning/15 px-3 py-1 text-xs font-bold text-foreground">
            {t("toChoose")}
          </span>
        </button>
      </li>
    );
  }
  const { course } = lesson;
  return (
    <li className="flex items-center">
      <Link
        href={today ? classHref(lesson) : readingHref(course.id, lesson.classId)}
        className={row}
      >
        {time}
        <span className="min-w-0 flex-1">
          <span className="block font-bold wrap-anywhere">
            {lesson.className} · {course.title}
          </span>
          <span className="block text-muted-foreground">
            {course.pages === 0
              ? t("officeFile")
              : course.page > 1
                ? t("resume", { page: course.page, total: course.pages })
                : t("pageOf", { page: 1, total: course.pages })}
          </span>
        </span>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
      </Link>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="me-2 size-11"
        aria-label={t("change", { lesson: `${lesson.className} ${lesson.startTime}` })}
        title={t("changeShort")}
        onClick={onChoose}
      >
        <Repeat aria-hidden />
      </Button>
    </li>
  );
}

/** Which course for this lesson? Those of the class first. */
function Chooser({
  lesson,
  courses,
  onClose,
}: {
  lesson: NextLesson | null;
  courses: CourseCard[];
  onClose: () => void;
}) {
  const t = useTranslations("briefcase");
  const extent = useExtent();
  const confirm = useConfirm();
  const [isPending, startTransition] = useTransition();
  const ofClass = (c: CourseCard) => c.classes.some((k) => k.id === lesson?.classId);
  const rank = (c: CourseCard) =>
    (ofClass(c) ? 0 : 2) + (c.subjectId === lesson?.subjectId ? 0 : 1);
  const list = courses.filter((c) => !c.past).sort((a, b) => rank(a) - rank(b));

  const choose = async (course: CourseCard | null) => {
    if (!lesson) return;
    // Pupils of one more class are about to see it.
    if (course?.shared && !ofClass(course)) {
      const agreed = await confirm({
        title: t("shareMoreTitle", { class: lesson.className }),
        description: t("shareMore", { class: lesson.className }),
        confirmLabel: t("shareMoreConfirm"),
      });
      if (!agreed) return;
    }
    startTransition(async () => {
      const { classId, subjectId, date, startTime } = lesson;
      const result = await chooseCourse({
        classId,
        subjectId,
        date,
        startTime,
        courseId: course?.id ?? null,
      }).catch(() => ({ error: "failed" as const }));
      if ("error" in result) toast.error(t(`errors.${result.error}`));
      else onClose();
    });
  };

  return (
    <Dialog open={!!lesson} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("chooseTitle")}</DialogTitle>
          <DialogDescription>
            {lesson && `${lesson.className} · ${lesson.subject} · ${lesson.startTime}`}
          </DialogDescription>
        </DialogHeader>
        {list.length === 0 ? (
          <div className="flex flex-col items-start gap-4">
            <p>{t("nothingToChoose")}</p>
            <Button asChild>
              <Link href="/briefcase/new">
                <Plus aria-hidden />
                {t("add")}
              </Link>
            </Button>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {list.map((course) => (
              <li key={course.id}>
                <button
                  type="button"
                  disabled={isPending}
                  aria-pressed={lesson?.course?.id === course.id}
                  onClick={() => void choose(course)}
                  className={cn(
                    "flex min-h-14 w-full items-center gap-3 rounded-xl border px-3 py-2 text-start outline-none hover:bg-brand-soft focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-60",
                    lesson?.course?.id === course.id && "border-brand-ink bg-brand-soft"
                  )}
                >
                  <KindIcon kind={course.kind} className="size-9" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold wrap-anywhere">{course.title}</span>
                    <span className="block text-xs text-muted-foreground">
                      {[course.classes.map((c) => c.name).join(", "), extent(course)]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Card({
  user,
  kept,
  course,
}: {
  user: string;
  kept: KeptCourse[] | null;
  course: CourseCard;
}) {
  const t = useTranslations("briefcase");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const confirm = useConfirm();
  const extent = useExtent();
  const online = useOnline();
  const [isPending, startTransition] = useTransition();
  const mine = kept?.find((k) => k.course.id === course.id);

  const keep = () =>
    startTransition(async () => {
      try {
        if (mine?.pinned) await dropCourse(user, course.id);
        else await keepCourse(user, course.id, locale);
        toast.success(mine?.pinned ? t("dropped") : t("kept"));
      } catch {
        toast.error(t("errors.keep"));
      }
    });
  const remove = async () => {
    const agreed = await confirm({
      title: t("deleteTitle", { title: course.title }),
      description: course.shared ? t("deleteShared") : t("deleteText"),
      confirmLabel: tCommon("delete"),
      destructive: true,
      icon: Trash2,
    });
    if (!agreed) return;
    startTransition(async () => {
      const result = await deleteCourse(course.id).catch(() => ({
        error: "failed" as const,
      }));
      if ("error" in result) toast.error(t(`errors.${result.error}`));
      else toast.success(t("deleted"));
    });
  };

  return (
    <li className="relative flex rounded-2xl border bg-card shadow-sm transition-shadow hover:shadow-md">
      <Link
        href={readingHref(course.id)}
        className="flex min-w-0 flex-1 items-start gap-3 rounded-2xl p-4 pe-14 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:flex-col"
      >
        <KindIcon kind={course.kind} />
        <span className="flex min-w-0 flex-1 flex-col gap-1 sm:-me-10">
          <span className="font-bold wrap-anywhere">{course.title}</span>
          <span className="text-muted-foreground">
            {[
              course.classes.map((c) => c.name).join(", ") || course.subject,
              extent(course),
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
          <span className="mt-1.5 flex flex-wrap gap-1.5 text-xs font-semibold">
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-foreground!",
                course.shared ? "chip-mint" : "chip-lavender"
              )}
            >
              {course.shared ? (
                <Users aria-hidden className="size-3.5" />
              ) : (
                <Lock aria-hidden className="size-3.5" />
              )}
              {course.shared ? t("shared") : t("private")}
            </span>
            {mine && (
              <span className="inline-flex items-center gap-1 rounded-full chip-aqua px-2.5 py-1 text-foreground!">
                <CloudDownload aria-hidden className="size-3.5" />
                {t("onDevice")}
              </span>
            )}
          </span>
        </span>
      </Link>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute end-2 top-2 size-11"
            disabled={isPending}
            aria-label={t("more", { title: course.title })}
          >
            {isPending ? (
              <LoaderCircle aria-hidden className="animate-spin" />
            ) : (
              <EllipsisVertical aria-hidden />
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem asChild>
            <Link href={`/briefcase/${course.id}/edit`}>
              <Pencil aria-hidden />
              {t("edit")}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!mine?.pinned && !online} onSelect={keep}>
            {mine?.pinned ? <CloudOff aria-hidden /> : <CloudDownload aria-hidden />}
            {mine?.pinned ? t("drop") : t("keep")}
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => void remove()}>
            <Trash2 aria-hidden />
            {tCommon("delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}
