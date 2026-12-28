"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { BookX, Check, ListChecks } from "lucide-react";
import { CourseReader } from "@/components/briefcase/course-reader";
import { useKeptSources } from "@/components/briefcase/use-kept-sources";
import { Button } from "@/components/ui/button";
import {
  type KeptRoll,
  saveState,
  useClassState,
} from "@/lib/briefcase/class-device";
import { type ClassLesson, timeLeft } from "@/lib/briefcase/class-rules";
import {
  type KeptCourse,
  prepareBriefcase,
  savePage,
  useKept,
  waitingPage,
} from "@/lib/briefcase/device";
import { pageWithin } from "@/lib/briefcase/rules";
import type { ReadingCourse } from "@/lib/briefcase/types";
import { useMounted, useOnline } from "@/lib/lesson-book/device";
import { Finish } from "./finish";
import { RollSheet } from "./roll-sheet";
import { Start } from "./start";
import { ClassSync } from "./sync";

type Step = "start" | "lesson" | "roll" | "finish";
const STEPS: Step[] = ["start", "lesson", "roll", "finish"];

const stepInAddress = (): Step => {
  const asked = new URLSearchParams(window.location.search).get("step");
  return STEPS.find((s) => s === asked) ?? "start";
};

/** The step is in the address: going back leaves it, and a phone that closed
 *  the page comes back to it. */
function useStep() {
  const [step, setStep] = useState(stepInAddress);
  useEffect(() => {
    const back = () => setStep(stepInAddress());
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  const go = (next: Step, replace = false) => {
    const query = new URLSearchParams(window.location.search);
    if (next === "start") query.delete("step");
    else query.set("step", next);
    const address = `${window.location.pathname}?${query}`;
    if (replace) window.history.replaceState(null, "", address);
    else window.history.pushState(null, "", address);
    setStep(next);
    window.scrollTo(0, 0);
  };
  return [step, go] as const;
}

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** "Fin dans 38 minutes" */
export function useTimeLeft(lesson: ClassLesson) {
  const t = useTranslations("classroom");
  const left = timeLeft(lesson, useNow());
  if (!left) return t("over");
  // Another day: the time of the lesson says more.
  if (left.minutes > 180) return `${lesson.startTime} – ${lesson.endTime}`;
  return t(left.until === "start" ? "startsIn" : "endsIn", {
    minutes: left.minutes,
  });
}

export type RoomProps = {
  user: string;
  lesson: ClassLesson;
  /** When `lesson` was read from the server. */
  preparedAt: string;
  /** Its pages on the server; without network, only the kept ones are. */
  reading: ReadingCourse | null;
  /** From the page kept on the device: how to leave it. */
  onLeave?: () => void;
};

/** One lesson, from the door to the signature. */
export function ClassRoom(props: RoomProps) {
  // What the device noted only exists in the browser.
  return useMounted() ? <Room {...props} /> : <div className="h-dvh bg-background" />;
}

function Room({ user, lesson, preparedAt, reading, onLeave }: RoomProps) {
  const t = useTranslations("classroom");
  const locale = useLocale();
  const online = useOnline();
  const [asked, go] = useStep();
  const step = asked === "roll" && !lesson.roll ? "start" : asked;
  const state = useClassState(user, lesson.key);
  const kept = useKept(user);
  const { course } = lesson;
  const found = kept?.find((k) => k.course.id === course?.id) ?? null;
  // An older copy only serves without network.
  const copy =
    found && (!reading || found.course.version === reading.version) ? found : null;
  const missing = online && !!course && !!kept && !copy;

  // The network may leave in the middle of the lesson.
  useEffect(() => {
    if (missing) prepareBriefcase(user, locale).catch(() => {});
  }, [missing, user, locale]);

  const local = state?.roll;
  // What was taken here says more than an older answer of the server.
  const mine: KeptRoll | null =
    local &&
    (local.state === "waiting" ||
      (local.state === "sent" && local.takenAt > preparedAt))
      ? local
      : null;
  const roll = lesson.roll && {
    called: !!mine || lesson.roll.called,
    waiting: mine?.state === "waiting",
    refused: local?.state === "refused" ? (local.error ?? "invalid") : null,
    pupils: mine?.pupils ?? lesson.roll.pupils,
  };

  const start = (replace = false) => {
    if (course && course.pages > 0 && state?.from === undefined) {
      const page = pageWithin(
        waitingPage(user, course.id, lesson.classId) ?? course.page,
        course.pages
      );
      saveState(user, lesson, { from: page, to: page, page });
    }
    go("lesson", replace);
  };
  const reach = (page: number) => {
    if (!course) return;
    saveState(user, lesson, { page, to: Math.max(state?.to ?? page, page) });
    void savePage(user, { courseId: course.id, classId: lesson.classId, page });
  };

  return (
    <>
      <ClassSync user={user} prepare={false} book />
      {step === "start" && (
        <Start
          lesson={lesson}
          state={state}
          user={user}
          roll={roll}
          courseHere={!!copy}
          looking={kept === null}
          onLeave={onLeave}
          onStart={() => start()}
          onRoll={() => go("roll")}
          onFinish={() => go("finish")}
        />
      )}
      {step === "lesson" && (
        <InClass
          lesson={lesson}
          reading={reading}
          copy={copy}
          looking={kept === null}
          page={state?.page ?? course?.page ?? 1}
          onReach={reach}
          onClose={() => go("start")}
          actions={
            <div className="grid grid-cols-2 gap-3">
              <Button
                type="button"
                size="lg"
                variant="outline"
                disabled={!roll}
                onClick={() => go("roll")}
              >
                <ListChecks aria-hidden />
                {t(roll?.called ? "rollDone" : "roll")}
              </Button>
              <Button type="button" size="lg" onClick={() => go("finish")}>
                <Check aria-hidden />
                {t("finish")}
              </Button>
            </div>
          }
        />
      )}
      {step === "roll" && roll && (
        <RollSheet
          user={user}
          lesson={lesson}
          pupils={state?.draft ?? roll.pupils}
          called={roll.called && !state?.draft}
          onBack={() => go(state?.from === undefined ? "start" : "lesson")}
          onSaved={() => {
            if (state?.from === undefined) start(true);
            else go("lesson", true);
          }}
        />
      )}
      {step === "finish" && (
        <Finish
          user={user}
          lesson={lesson}
          state={state}
          roll={roll?.called ? roll.pupils : null}
          onBack={() => go("lesson")}
          onLeave={onLeave}
        />
      )}
    </>
  );
}

function InClass({
  lesson,
  reading,
  copy: latest,
  looking,
  page,
  onReach,
  onClose,
  actions,
}: {
  lesson: ClassLesson;
  reading: ReadingCourse | null;
  copy: KeptCourse | null;
  looking: boolean;
  page: number;
  onReach: (page: number) => void;
  onClose: () => void;
  actions: React.ReactNode;
}) {
  const t = useTranslations("classroom");
  const detail = useTimeLeft(lesson);
  // Taken once: a page being read is not loaded again.
  const [copy, setCopy] = useState(latest);
  if (!copy && latest) setCopy(latest);
  const { urls, fileUrl } = useKeptSources(copy);
  if (looking) return <div className="h-dvh bg-background" />;

  const course = copy?.course ?? reading;
  return (
    <CourseReader
      title={`${lesson.className} · ${lesson.subject}`}
      detail={detail}
      pages={
        copy
          ? copy.course.pages.map((p, i) => ({ ...p, src: urls[i] }))
          : (reading?.pages ?? [])
      }
      file={
        course?.fileName
          ? {
              href: fileUrl ?? `/api/briefcase/courses/${course.id}/file`,
              name: course.fileName,
            }
          : null
      }
      note={course?.note}
      start={page}
      onReach={onReach}
      back="/briefcase"
      hardBack={onClose}
      actions={actions}
      empty={
        course ? undefined : (
          <div className="flex max-w-sm flex-col items-center gap-3">
            <BookX aria-hidden className="size-10 text-muted-foreground" />
            <p className="font-bold">
              {t(lesson.course ? "courseMissing" : "noCourse")}
            </p>
            <p className="text-muted-foreground">
              {t(lesson.course ? "courseMissingText" : "noCourseText")}
            </p>
          </div>
        )
      }
    />
  );
}
