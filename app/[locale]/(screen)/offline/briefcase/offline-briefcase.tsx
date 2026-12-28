"use client";

import { useEffect, useMemo, useState } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { ChevronRight, CloudOff } from "lucide-react";
import { CourseReader } from "@/components/briefcase/course-reader";
import { KindIcon, useExtent } from "@/components/briefcase/ui";
import { EmptyState } from "@/components/empty-state";
import {
  type KeptCourse,
  type KeptPlan,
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

type Open = { courseId: string; classId: string | null };

function Kept() {
  const t = useTranslations("briefcase");
  const locale = useLocale();
  const online = useOnline();
  const [{ user, plan }] = useState(lastUser);
  const kept = useKept(user);
  // The course that was asked for when the network was found missing.
  const [open, setOpen] = useState<Open | null>(() => {
    const wanted = new URLSearchParams(window.location.search);
    const courseId = wanted.get("course");
    return courseId ? { courseId, classId: wanted.get("class") } : null;
  });
  // Turning back closes the course, not the page.
  useEffect(() => {
    const back = () => setOpen(null);
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  const read = (next: Open) => {
    window.history.pushState(null, "", window.location.pathname);
    setOpen(next);
  };

  if (!kept || !user) {
    return kept || !user ? <Nothing /> : null;
  }
  const course = open && kept.find((k) => k.course.id === open.courseId);
  if (course) {
    return (
      <KeptReader
        key={course.course.id}
        user={user}
        kept={course}
        classId={open.classId}
        onClose={() => setOpen(null)}
      />
    );
  }
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6 text-sm">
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
          {t("notKept")}
        </p>
      )}
      {kept.length === 0 ? (
        <Nothing />
      ) : (
        <>
          {plan && <Day plan={plan} kept={kept} onOpen={read} />}
          <KeptList kept={kept} onOpen={read} />
        </>
      )}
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

function Day({
  plan,
  kept,
  onOpen,
}: {
  plan: KeptPlan;
  kept: KeptCourse[];
  onOpen: (open: Open) => void;
}) {
  const t = useTranslations("briefcase");
  const format = useFormatter();
  // A plan of last week says nothing about today.
  const [today] = useState(schoolDate);
  const lessons = plan.lessons.filter(
    (l) => l.course && kept.some((k) => k.course.id === l.course!.id)
  );
  if (plan.date < today || lessons.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold first-letter:uppercase">
        {format.dateTime(new Date(plan.date), {
          weekday: "long",
          day: "numeric",
          month: "long",
          timeZone: "UTC",
        })}
      </h2>
      <ol className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
        {lessons.map((l) => (
          <li key={l.id}>
            <Row onClick={() => onOpen({ courseId: l.course!.id, classId: l.classId })}>
              <span className="w-12 shrink-0 font-bold text-brand-ink tabular-nums">{l.startTime}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold wrap-anywhere">
                  {l.className} · {l.course!.title}
                </span>
                <span className="block text-muted-foreground">
                  {l.course!.pages === 0
                    ? t("officeFile")
                    : t("pageOf", { page: l.course!.page, total: l.course!.pages })}
                </span>
              </span>
            </Row>
          </li>
        ))}
      </ol>
    </section>
  );
}

function KeptList({
  kept,
  onOpen,
}: {
  kept: KeptCourse[];
  onOpen: (open: Open) => void;
}) {
  const t = useTranslations("briefcase");
  const extent = useExtent();
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{t("onThisDevice")}</h2>
      <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
        {kept.map(({ course }) => (
          <li key={course.id}>
            <Row onClick={() => onOpen({ courseId: course.id, classId: null })}>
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
      <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground rtl:rotate-180" />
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
  const { course, pages, file } = kept;
  // One address per page, for as long as the course is open.
  const urls = useMemo(() => pages.map((p) => URL.createObjectURL(p)), [pages]);
  const fileUrl = useMemo(() => file && URL.createObjectURL(file), [file]);
  useEffect(
    () => () => {
      // Later: the same addresses are used again when React runs this twice.
      setTimeout(() => {
        for (const url of [...urls, fileUrl]) if (url) URL.revokeObjectURL(url);
      }, 60_000);
    },
    [urls, fileUrl]
  );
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
