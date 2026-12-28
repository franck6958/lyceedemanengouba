"use client";

import type { ReactNode } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import {
  BookOpen,
  ChevronRight,
  CircleCheck,
  CircleX,
  Clock,
  CloudOff,
  ListChecks,
  type LucideIcon,
  NotebookPen,
  Play,
  QrCode,
  WifiOff,
} from "lucide-react";
import { ScreenFrame } from "@/components/briefcase/ui";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { ClassState } from "@/lib/briefcase/class-device";
import {
  type ClassLesson,
  countRoll,
  type Presence,
  type RollEntry,
} from "@/lib/briefcase/class-rules";
import { waitingPage } from "@/lib/briefcase/device";
import { useOnline, useWaiting } from "@/lib/lesson-book/device";
import { cn } from "@/lib/utils";

/** The door of the class: checked in, and everything at hand. */
export function Start({
  user,
  lesson,
  state,
  roll,
  courseHere,
  looking,
  onLeave,
  onStart,
  onRoll,
  onFinish,
}: {
  user: string;
  lesson: ClassLesson;
  state: ClassState | undefined;
  roll: {
    called: boolean;
    waiting: boolean;
    refused: string | null;
    pupils: RollEntry[];
  } | null;
  /** The course is on this device. */
  courseHere: boolean;
  /** Not known yet. */
  looking: boolean;
  onLeave?: () => void;
  onStart: () => void;
  onRoll: () => void;
  onFinish: () => void;
}) {
  const t = useTranslations("classroom");
  const online = useOnline();
  const { course, form } = lesson;
  const book = useBook(user, lesson, state);
  const counts = roll && countRoll(roll.pupils);
  // Read further without network: the device knows it first.
  const page =
    state?.page ??
    (course && waitingPage(user, course.id, lesson.classId)) ??
    course?.page ??
    1;
  const canRead = looking || courseHere || online;

  return (
    <ScreenFrame
      title={t("title")}
      back="/briefcase"
      onBack={onLeave}
      footer={
        <div className="flex flex-col gap-2.5 sm:flex-row-reverse">
          <Button type="button" size="lg" className="sm:flex-1" onClick={onStart}>
            <Play aria-hidden />
            {t(state?.from === undefined ? "begin" : "goOn")}
          </Button>
          {roll && (
            <Button type="button" size="lg" variant="outline" className="sm:flex-1" onClick={onRoll}>
              <ListChecks aria-hidden />
              {t(roll.called ? "rollAgain" : "rollFirst")}
            </Button>
          )}
        </div>
      }
    >
      <PresenceCard lesson={lesson} presence={presenceOf(lesson, state)} />

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">
          {t(course && canRead && roll ? "allReady" : "forLesson")}
        </h2>
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
          <Row
            icon={BookOpen}
            chip="chip-lavender"
            title={t("course")}
            text={
              course
                ? course.pages === 0
                  ? course.title
                  : t("courseAt", { title: course.title, page })
                : t("noCourse")
            }
            state={!course ? "todo" : canRead ? "ok" : "offline"}
            onClick={course ? onStart : undefined}
            href={course ? undefined : "/briefcase"}
          />
          <Row
            icon={ListChecks}
            chip="chip-mint"
            title={t("theRoll")}
            text={
              !roll || !counts
                ? t("notYourClass")
                : roll.refused
                  ? t(`rollErrors.${roll.refused}`)
                  : !roll.called
                    ? t("pupils", { count: counts.enrolled })
                    : [
                        t("rollCount", counts),
                        roll.waiting && t("waitsNetwork"),
                      ]
                        .filter(Boolean)
                        .join(" · ")
            }
            state={!roll || roll.refused ? "todo" : roll.waiting ? "offline" : "ok"}
            onClick={roll ? onRoll : undefined}
          />
          <Row
            icon={NotebookPen}
            chip="chip-periwinkle"
            title={t("book")}
            text={t(form ? `bookIs.${book}` : "notYourClass")}
            state={!form || book === "check" ? "todo" : book === "kept" ? "offline" : "ok"}
            onClick={form ? onFinish : undefined}
          />
        </ul>
      </section>

      <p className="flex items-start gap-3 text-muted-foreground">
        <WifiOff aria-hidden className="mt-0.5 size-5 shrink-0 text-brand-ink" />
        {t("anyNetwork")}
      </p>
    </ScreenFrame>
  );
}

/** Where the lesson book stands: signed here and sent, kept, or still to do. */
export function useBook(
  user: string,
  lesson: ClassLesson,
  state: ClassState | undefined
) {
  const waiting = useWaiting(user).find((w) => w.key === lesson.form?.key);
  if (waiting) {
    return waiting.state === "waiting" ? ("kept" as const) : ("check" as const);
  }
  const done =
    state?.signed || (lesson.form?.status && lesson.form.status !== "draft");
  return done ? ("signed" as const) : ("ready" as const);
}

function presenceOf(
  lesson: ClassLesson,
  state: ClassState | undefined
): Presence | null {
  const here = state?.presence;
  // The server's word, with what the scan said besides.
  if (lesson.presence) {
    return { ...lesson.presence, doubtful: here?.doubtful, time: lesson.presence.time ?? here?.time };
  }
  return here ?? null;
}

function PresenceCard({
  lesson,
  presence,
}: {
  lesson: ClassLesson;
  presence: Presence | null;
}) {
  const t = useTranslations("classroom");
  const tCheck = useTranslations("teacherAttendance.checkIn");
  const format = useFormatter();
  const locale = useLocale();
  const when = t("when", {
    day: format.dateTime(new Date(lesson.date), {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    }),
    start: lesson.startTime,
    end: lesson.endTime,
  });
  const what = [lesson.room, lesson.className, lesson.subject]
    .filter(Boolean)
    .join(" · ");
  const missing = lesson.checkIn && !presence;

  if (!presence) {
    return (
      <section className="flex flex-col gap-3 rounded-3xl border bg-grad-soft p-5 text-center">
        <h2 className="text-xl font-bold wrap-anywhere">{what}</h2>
        <p className="first-letter:uppercase">{when}</p>
        {missing && (
          <div className="flex flex-col items-center gap-3 border-t pt-4">
            <p className="font-semibold">{t("notCheckedIn")}</p>
            <CheckInButton locale={locale} />
          </div>
        )}
      </section>
    );
  }
  const { status, time, lateMinutes, doubtful, reason } = presence;
  const refused = status === "refused";
  const good = status === "present" || status === "already";
  const Icon = good ? CircleCheck : refused ? CircleX : Clock;
  return (
    <section
      role="status"
      className={cn(
        "flex flex-col items-center gap-2 rounded-3xl px-5 py-6 text-center text-white",
        good ? "bg-[#0b6e61]" : refused ? "bg-[#a3153a]" : "bg-[#92400e]"
      )}
    >
      <Icon aria-hidden className="size-12" />
      <h2 className="text-xl font-bold">
        {refused
          ? t("refused")
          : status === "already"
            ? tCheck("result.present")
            : tCheck(`result.${status}`)}
      </h2>
      <p className="font-medium wrap-anywhere">{what}</p>
      <p className="first-letter:uppercase">{when}</p>
      {status === "kept" && time && <p>{tCheck("hint.kept", { time })}</p>}
      {status !== "kept" && time && (
        <p>
          {[
            tCheck("hint.at", { time }),
            !!lateMinutes && tCheck("hint.lateBy", { minutes: lateMinutes }),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
      {doubtful && <p>{tCheck("hint.doubtful")}</p>}
      {refused && (
        <>
          <p>{tCheck(`result.${reason ?? "error"}`)}</p>
          <CheckInButton locale={locale} />
        </>
      )}
    </section>
  );
}

function CheckInButton({ locale }: { locale: string }) {
  const t = useTranslations("teacherAttendance.checkIn");
  return (
    <Button asChild variant="outline" className="text-foreground">
      {/* A full load: the page kept offline knows nothing else. */}
      <a href={`/${locale}/teacher-attendance/check-in`}>
        <QrCode aria-hidden />
        {t("title")}
      </a>
    </Button>
  );
}

const STATES = {
  ok: { icon: CircleCheck, look: "text-success", key: "is.ok" },
  offline: { icon: CloudOff, look: "text-warning", key: "is.offline" },
  todo: { icon: ChevronRight, look: "text-muted-foreground", key: null },
} as const;

function Row({
  icon: Icon,
  chip,
  title,
  text,
  state,
  onClick,
  href,
}: {
  icon: LucideIcon;
  chip: string;
  title: string;
  text: string;
  state: keyof typeof STATES;
  onClick?: () => void;
  href?: string;
}) {
  const t = useTranslations("classroom");
  const { icon: StateIcon, look, key } = STATES[state];
  const row = cn(
    "flex min-h-18 w-full items-center gap-3 px-4 py-3 text-start outline-none",
    (onClick || href) &&
      "hover:bg-brand-soft/60 focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50"
  );
  const content: ReactNode = (
    <>
      <span
        aria-hidden
        className={cn("grid size-11 shrink-0 place-items-center rounded-xl", chip)}
      >
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{title}</span>
        <span className="block text-muted-foreground wrap-anywhere">{text}</span>
      </span>
      {(key || onClick || href) && (
        <>
          <StateIcon aria-hidden className={cn("size-6 shrink-0", look)} />
          {key && <span className="sr-only">{t(key)}</span>}
        </>
      )}
    </>
  );
  return (
    <li>
      {onClick ? (
        <button type="button" onClick={onClick} className={row}>
          {content}
        </button>
      ) : href ? (
        <Link href={href} className={row}>
          {content}
        </Link>
      ) : (
        <div className={row}>{content}</div>
      )}
    </li>
  );
}
