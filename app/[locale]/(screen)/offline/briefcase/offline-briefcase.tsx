"use client";

import { useEffect, useState } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { ChevronRight, CloudOff } from "lucide-react";
import { CourseReader } from "@/components/briefcase/course-reader";
import { ClassRoom } from "@/components/briefcase/class/room";
import { ClassSync } from "@/components/briefcase/class/sync";
import { KindIcon, useExtent } from "@/components/briefcase/ui";
import { useKeptSources } from "@/components/briefcase/use-kept-sources";
import { EmptyState } from "@/components/empty-state";
import { useClassPlan } from "@/lib/briefcase/class-device";
import type { ClassPlan } from "@/lib/briefcase/class-rules";
import {
  type KeptCourse,
  lastUser,
  savePage,
  useKept,
  waitingPage,
} from "@/lib/briefcase/device";
import { useMounted, useOnline } from "@/lib/lesson-book/device";

export function OfflineBriefcase() {
  return useMounted() ? <Kept /> : null;
}

/** The date in Cameroon, one hour ahead all year round. */
const schoolDate = () =>
  new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 10);

/** What the address asks for: a lesson to give, or a course to read. */
type Open = { search: string; courseId: string | null; classId: string | null };
const openInAddress = (): Open | null => {
  const { search } = window.location;
  const wanted = new URLSearchParams(search);
  const courseId = wanted.get("course");
  return courseId || wanted.get("lesson")
    ? { search, courseId, classId: wanted.get("class") }
    : null;
};

function Kept() {
  const t = useTranslations("briefcase");
  const locale = useLocale();
  const online = useOnline();
  const [user] = useState(lastUser);
  const kept = useKept(user);
  const plan = useClassPlan(user);
  const [open, setOpen] = useState(openInAddress);
  // Turning back closes the course, not the page.
  useEffect(() => {
    const back = () => setOpen(openInAddress());
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  const read = (query: Record<string, string>) => {
    window.history.pushState(null, "", `?${new URLSearchParams(query)}`);
    setOpen(openInAddress());
  };
  const close = () => {
    window.history.replaceState(null, "", window.location.pathname);
    setOpen(null);
  };

  if (!kept || !user) {
    return kept || !user ? <Nothing /> : null;
  }
  const asked = open && !open.courseId ? new URLSearchParams(open.search) : null;
  const lesson = asked
    ? plan?.lessons.find(
        (l) =>
          l.classId === asked.get("class") &&
          l.date === asked.get("date") &&
          l.startTime <= (asked.get("start") ?? "") &&
          (asked.get("start") ?? "") < l.endTime
      )
    : undefined;
  if (plan && lesson) {
    return (
      <ClassRoom
        key={lesson.key}
        user={user}
        lesson={lesson}
        preparedAt={plan.preparedAt}
        reading={null}
        onLeave={close}
      />
    );
  }
  const course = open?.courseId
    ? kept.find((k) => k.course.id === open.courseId)
    : undefined;
  if (course) {
    return (
      <KeptReader
        key={course.course.id}
        user={user}
        kept={course}
        classId={open!.classId}
        onClose={close}
      />
    );
  }
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6 text-sm">
      <ClassSync user={user} prepare={false} book />
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <p role="status" className="rounded-2xl bg-brand-soft px-4 py-3">
        {online ? (
          <>
            {t("backOnline")}{" "}
            {/* A full load: this page only knows what the device kept. */}
            <a href={`/${locale}/briefcase`} className="font-semibold underline">
              {t("openOnline")}
            </a>
          </>
        ) : (
          t("offline")
        )}
      </p>
      {open && !course && (
        <p role="alert" className="rounded-2xl bg-warning/10 px-4 py-3">
          {t(open.courseId ? "notKept" : "lessonNotKept")}
        </p>
      )}
      {plan && <Days plan={plan} onOpen={read} />}
      {kept.length > 0 && <KeptList kept={kept} onOpen={read} />}
      {kept.length === 0 && !plan?.lessons.length && <Nothing />}
    </main>
  );
}

function Nothing() {
  const t = useTranslations("briefcase");
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6">
      <EmptyState icon={CloudOff} title={t("noneKeptTitle")} text={t("noneKept")} />
    </div>
  );
}

/** The lessons to give, day by day. */
function Days({
  plan,
  onOpen,
}: {
  plan: ClassPlan;
  onOpen: (query: Record<string, string>) => void;
}) {
  const t = useTranslations("briefcase");
  const format = useFormatter();
  // A plan of last week says nothing about today.
  const [today] = useState(schoolDate);
  const days = [...new Set(plan.lessons.map((l) => l.date))].filter((d) => d >= today);
  return days.map((day) => (
    <section key={day} className="flex flex-col gap-3">
      <h2 className="text-lg font-bold first-letter:uppercase">
        {format.dateTime(new Date(day), {
          weekday: "long",
          day: "numeric",
          month: "long",
          timeZone: "UTC",
        })}
      </h2>
      <ol className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
        {plan.lessons
          .filter((l) => l.date === day)
          .map((l) => (
            <li key={l.key}>
              <Row
                onClick={() =>
                  onOpen({
                    lesson: "1",
                    class: l.classId,
                    date: l.date,
                    start: l.startTime,
                  })
                }
              >
                <span className="w-12 shrink-0 font-bold text-brand-ink tabular-nums">{l.startTime}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold wrap-anywhere">
                    {l.className} · {l.course?.title ?? l.subject}
                  </span>
                  <span className="block text-muted-foreground">
                    {!l.course
                      ? t("noCourse")
                      : l.course.pages === 0
                        ? t("officeFile")
                        : t("pageOf", {
                            page:
                              waitingPage(plan.userId, l.course.id, l.classId) ??
                              l.course.page,
                            total: l.course.pages,
                          })}
                  </span>
                </span>
              </Row>
            </li>
          ))}
      </ol>
    </section>
  ));
}

function KeptList({
  kept,
  onOpen,
}: {
  kept: KeptCourse[];
  onOpen: (query: Record<string, string>) => void;
}) {
  const t = useTranslations("briefcase");
  const extent = useExtent();
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{t("onThisDevice")}</h2>
      <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
        {kept.map(({ course }) => (
          <li key={course.id}>
            <Row onClick={() => onOpen({ course: course.id })}>
              <KindIcon kind={course.kind} />
              <span className="min-w-0 flex-1">
                <span className="block font-bold wrap-anywhere">{course.title}</span>
                <span className="block text-muted-foreground">
                  {[
                    course.classes.map((c) => c.name).join(", "),
                    extent({ kind: course.kind, pages: course.pages.length }),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
            </Row>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Row({
  onClick,
  children,
}: {
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-start outline-none hover:bg-brand-soft/60 focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50"
    >
      {children}
      <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
    </button>
  );
}

function KeptReader({
  user,
  kept,
  classId,
  onClose,
}: {
  user: string;
  kept: KeptCourse;
  classId: string | null;
  onClose: () => void;
}) {
  const { course } = kept;
  const { urls, fileUrl } = useKeptSources(kept);
  const klass = course.classes.find((c) => c.id === classId) ?? null;
  return (
    <CourseReader
      title={course.title}
      detail={[klass?.name, course.subject].filter(Boolean).join(" · ")}
      pages={course.pages.map((p, i) => ({ ...p, src: urls[i] }))}
      file={fileUrl && course.fileName ? { href: fileUrl, name: course.fileName } : null}
      note={course.note}
      start={
        waitingPage(user, course.id, klass?.id ?? null) ??
        klass?.lastPage ??
        course.lastPage
      }
      onReach={(page) =>
        void savePage(user, { courseId: course.id, classId: klass?.id ?? null, page })
      }
      back="/briefcase"
      hardBack={onClose}
    />
  );
}
