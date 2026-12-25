import type { ReactNode } from "react";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, FileQuestion } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { schoolToday } from "@/lib/attendance";
import { requireRole } from "@/lib/auth/session";
import { getTeachingPairs, LESSON_BOOK_ROLES } from "@/lib/lesson-book";
import { mergeLessons } from "@/lib/day-attendance";
import { type SessionContent, sessionIssue } from "@/lib/lesson-session";
import {
  getNextLessonDate,
  getPreviousSession,
  getSequencesByClass,
  getSession,
  isDay,
} from "@/lib/lesson-sessions";
import { prisma } from "@/lib/prisma";
import { StateBadge } from "../state-badge";
import { Issue } from "../visas";
import { CorrectionPanel, VisaPanel } from "./review-panel";
import { SessionForm } from "./session-form";
import { History, SessionView } from "./session-view";

const EMPTY: SessionContent = {
  kind: "lesson",
  title: null,
  lesson: "",
  steps: {},
  context: null,
  expectedAction: null,
  resources: null,
  materials: null,
  homework: null,
  dueDate: null,
  observations: null,
  remediation: null,
};
const isTime = (value: string | undefined): value is string =>
  !!value && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

/** One session: its author fills and signs it, the staff reads it. */
export default async function SessionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const profile = await requireRole(...LESSON_BOOK_ROLES);
  const [{ id }, search, locale, t, format] = await Promise.all([
    params,
    searchParams,
    getLocale(),
    getTranslations("lessonBook"),
    getFormatter(),
  ]);
  const isNew = id === "new";
  const { staffId } = profile;
  const isAuthor = profile.role === "enseignant" && !!staffId;
  const [session, copied] = await Promise.all([
    isNew ? null : getSession(profile, locale, id),
    isNew && search.copy ? getSession(profile, locale, search.copy) : null,
  ]);
  // Deleted, sent back since, or not theirs to read. Said in the page itself:
  // notFound() sometimes leaves the answer hanging behind a loading screen.
  if (isNew ? !isAuthor : !session)
    return (
      <EmptyState
        icon={FileQuestion}
        title={t("missingTitle")}
        text={t("missingText")}
      >
        <Button asChild variant="outline">
          <Link href="/lesson-book">{t("back")}</Link>
        </Button>
      </EmptyState>
    );

  const today = schoolToday();
  const date = session?.date ?? (isDay(search.date) ? search.date : today);
  const back = isAuthor
    ? `/lesson-book?date=${date}`
    : profile.role === "censeur"
      ? session?.corrections.some((c) => c.status === "pending")
        ? "/lesson-book?view=corrections"
        : session?.status === "signed"
          ? "/lesson-book"
          : `/lesson-book?view=week&week=${date}`
      : `/lesson-book?week=${date}`;

  const header = (
    <>
      <Link
        href={back}
        className="flex min-h-11 items-center gap-2 self-start text-sm font-semibold text-brand-ink hover:underline"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {t("back")}
      </Link>
      <section className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border bg-grad-soft p-6">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight wrap-anywhere">
            {session
              ? `${session.className} · ${session.subject}`
              : t(copied ? "duplicateTitle" : "newTitle")}
          </h1>
          {(session || !copied) && (
            <p className="mt-1 text-sm text-muted-foreground first-letter:uppercase">
              {[
                format.dateTime(new Date(date), {
                  dateStyle: "full",
                  timeZone: "UTC",
                }),
                session?.startTime &&
                  `${session.startTime} – ${session.endTime}`,
                !isAuthor && session?.teacher,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
        </div>
        {session && <StateBadge state={session.status} />}
      </section>
    </>
  );

  if (!isAuthor && session) {
    // Nobody stamps their own sessions, even with two functions.
    const mayStamp =
      profile.role === "censeur" && (!staffId || session.staffId !== staffId);
    const pending = session.corrections.find((c) => c.status === "pending");
    const lessons =
      session.status === "signed" && mayStamp
        ? await prisma.lesson.findMany({
            where: {
              classId: session.classId,
              subjectId: session.subjectId,
              dayOfWeek: new Date(session.date).getUTCDay(),
            },
          })
        : [];
    const issue =
      session.status === "signed" && mayStamp
        ? sessionIssue(session, mergeLessons(lessons))
        : null;
    return (
      <Layout header={header}>
        <SessionView session={session} />
        <>
          {issue && issue.kind !== "noHours" && (
            <div className="rounded-2xl border bg-card p-4 shadow-sm">
              <Issue issue={issue} />
            </div>
          )}
          {mayStamp && session.status === "signed" && (
            <VisaPanel id={session.id} version={session.version} />
          )}
          {mayStamp && pending && <CorrectionPanel correction={pending} />}
          <History session={session} />
        </>
      </Layout>
    );
  }

  const pairs = await getTeachingPairs(staffId!, locale);
  const known = (classId?: string, subjectId?: string) =>
    pairs.find((p) => p.classId === classId && p.subjectId === subjectId);
  // From the timetable, or the only one there is; never guessed otherwise.
  const pair = session
    ? { classId: session.classId, subjectId: session.subjectId }
    : (known(search.class, search.subject) ??
      (pairs.length === 1 && !copied ? pairs[0] : null));
  const startTime =
    session?.startTime ?? (isTime(search.start) ? search.start : "");
  const [sequences, previous, nextDate] = await Promise.all([
    getSequencesByClass([
      ...new Set([
        ...pairs.map((p) => p.classId),
        ...(pair ? [pair.classId] : []),
      ]),
    ]),
    pair
      ? getPreviousSession(
          staffId!,
          pair.classId,
          pair.subjectId,
          date,
          startTime || "00:00",
        )
      : null,
    pair
      ? getNextLessonDate(
          profile.establishmentId,
          pair.classId,
          pair.subjectId,
          date,
        )
      : null,
  ]);

  return (
    <Layout header={header}>
      <SessionForm
        // A fresh form once saved or changed elsewhere.
        key={`${id} ${session?.version ?? search.copy ?? ""} ${session?.status ?? ""}`}
        session={
          session && {
            id: session.id,
            version: session.version,
            status: session.status,
            correcting: session.corrections.some((c) => c.status === "pending"),
          }
        }
        returned={
          session?.status === "draft" &&
          session.reviews[0]?.decision === "returned"
            ? (session.reviews[0].remark ?? "")
            : null
        }
        initial={{
          classId: pair?.classId ?? "",
          subjectId: pair?.subjectId ?? "",
          date,
          startTime,
          endTime: session?.endTime ?? (isTime(search.end) ? search.end : ""),
          sequenceId: session
            ? session.sequenceId
            : (previous?.sequenceId ?? null),
          content: session
            ? session.content
            : copied
              ? {
                  ...copied.content,
                  // Those belong to the class that was in front of them.
                  dueDate: null,
                  observations: null,
                  remediation: null,
                }
              : EMPTY,
        }}
        pairs={pairs}
        sequences={sequences}
        nextDate={nextDate}
      />
      <>
        {previous && (
          <section className="rounded-2xl border bg-card p-5 text-sm shadow-sm">
            <h2 className="font-bold">{t("previousSession")}</h2>
            <p className="text-xs text-muted-foreground first-letter:uppercase">
              {format.dateTime(new Date(previous.date), {
                weekday: "long",
                day: "numeric",
                month: "long",
                timeZone: "UTC",
              })}
            </p>
            {previous.title && (
              <p className="mt-2 font-semibold wrap-anywhere">
                {previous.title}
              </p>
            )}
            <p className="mt-1 line-clamp-6 whitespace-pre-line wrap-anywhere">
              {previous.lesson}
            </p>
            {previous.homework && (
              <p className="mt-2 rounded-xl bg-brand-soft px-3 py-2 wrap-anywhere">
                <b>{t("homeworkGiven")}</b> {previous.homework}
              </p>
            )}
          </section>
        )}
        {session && <History session={session} />}
      </>
    </Layout>
  );
}

function Layout({
  header,
  children: [main, side],
}: {
  header: ReactNode;
  children: [ReactNode, ReactNode];
}) {
  return (
    <div className="flex flex-col gap-4">
      {header}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-4">{main}</div>
        <aside className="flex min-w-0 flex-col gap-4">{side}</aside>
      </div>
    </div>
  );
}
