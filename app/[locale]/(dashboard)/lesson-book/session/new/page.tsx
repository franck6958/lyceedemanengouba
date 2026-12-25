import { UserX } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { SessionForm } from "@/components/lesson-book/session-form";
import { Field, Panel, Select } from "@/components/lesson-book/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { redirect } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { dayOf, isDay } from "@/lib/lesson-book/page";
import { getFilterOptions, getNewForm } from "@/lib/lesson-book/queries";
import { prisma } from "@/lib/prisma";
import { SessionAside } from "../aside";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export default async function NewSessionPage({
  searchParams,
}: PageProps<"/[locale]/lesson-book/session/new">) {
  const profile = await requireRole("enseignant");
  const [query, t, locale] = await Promise.all([
    searchParams,
    getTranslations("lessonBook"),
    getLocale(),
  ]);
  const { date, start, end, from, pair } = query;
  const [classId, subjectId] =
    typeof pair === "string" ? pair.split(":") : [query.class, query.subject];

  if (
    typeof classId === "string" &&
    typeof subjectId === "string" &&
    isDay(date) &&
    typeof start === "string" &&
    TIME.test(start) &&
    typeof end === "string" &&
    TIME.test(end) &&
    start < end
  ) {
    const slot = { classId, subjectId, date, startTime: start, endTime: end };
    // Written since the list was shown, or already there at that time.
    const existing = await prisma.lessonNote.findFirst({
      where: {
        staffId: profile.staffId ?? "",
        classId,
        subjectId,
        date: new Date(date),
        startTime: start,
      },
      select: { id: true },
    });
    if (existing) {
      return redirect({ href: `/lesson-book/session/${existing.id}`, locale });
    }
    const data = await getNewForm(
      profile,
      locale,
      slot,
      typeof from === "string" ? from : undefined
    );
    if (!data) {
      return (
        <EmptyState
          icon={UserX}
          title={t("notYoursTitle")}
          text={t("notYours")}
        />
      );
    }
    return (
      <SessionForm key={`${data.key}:${from ?? ""}`} user={profile.id} data={data}>
        <SessionAside profile={profile} values={data.values} noteId={null} />
      </SessionForm>
    );
  }

  // Outside the timetable: a catch-up lesson, an exchange of hours.
  const { classes, subjects } = await getFilterOptions(profile, locale);
  const pairs = await prisma.staffAssignment.findMany({
    where: {
      staffId: profile.staffId ?? "",
      class: { schoolYear: { isCurrent: true } },
    },
    select: { classId: true, subjectId: true },
  });
  if (pairs.length === 0) {
    return (
      <EmptyState
        icon={UserX}
        title={t("noPairsTitle")}
        text={t("noAssignment")}
      />
    );
  }
  const name = (list: { id: string; name: string }[], id: string) =>
    list.find((x) => x.id === id)?.name ?? "—";
  return (
    <Panel title={t("outside")} className="max-w-2xl">
      <form className="flex flex-col gap-4">
        <Field label={t("classSubject")}>
          <Select name="pair" required defaultValue="">
            <option value="" disabled>
              {t("choose")}
            </option>
            {pairs.map((p) => (
              <option
                key={`${p.classId}:${p.subjectId}`}
                value={`${p.classId}:${p.subjectId}`}
              >
                {name(classes, p.classId)} · {name(subjects, p.subjectId)}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t("fields.date")}>
            <Input name="date" type="date" required defaultValue={dayOf(date)} />
          </Field>
          <Field label={t("fields.startTime")}>
            <Input name="start" type="time" required />
          </Field>
          <Field label={t("fields.endTime")}>
            <Input name="end" type="time" required />
          </Field>
        </div>
        {typeof start === "string" && typeof end === "string" && (
          <p role="alert" className="font-semibold text-destructive">
            {t("errors.endTime")}
          </p>
        )}
        <Button type="submit" className="sm:self-start">
          {t("continue")}
        </Button>
      </form>
    </Panel>
  );
}
