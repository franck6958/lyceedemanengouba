import { CircleAlert, CircleCheck } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { Panel } from "@/components/lesson-book/ui";
import { SettingsHelp } from "@/components/teacher-attendance/settings-help";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { pushEnabled } from "@/lib/notifications/push";
import { smsEnabled } from "@/lib/notifications/sms";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/teacher-attendance/planned";
import { getReadiness } from "@/lib/teacher-attendance/queries";
import { DECIDERS, sameRoom } from "@/lib/teacher-attendance/rules";
import { CivilityForm } from "./civility-form";
import { FollowedPanel, PlacePanel, RoomsPanel, RulesPanel } from "./settings-panels";

export default async function SettingsPage() {
  const profile = await requireRole(...DECIDERS);
  const { establishmentId } = profile;
  const [t, format, settings, ready, rooms, staff] = await Promise.all([
    getTranslations("teacherAttendance.settings"),
    getFormatter(),
    getSettings(establishmentId),
    getReadiness(establishmentId),
    prisma.room.findMany({
      where: { establishmentId },
      select: { id: true, name: true },
    }),
    prisma.staff.findMany({
      where: { establishmentId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        userLink: { select: { role: true } },
        _count: { select: { lessons: true } },
      },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    }),
  ]);
  // Those who teach, and those already chosen whatever became of them.
  const teachers = staff
    .filter(
      (s) =>
        s._count.lessons > 0 ||
        s.userLink?.role === "enseignant" ||
        settings.followedIds.includes(s.id)
    )
    .map((s) => ({ id: s.id, name: `${s.lastName} ${s.firstName}` }));
  const byName = new Intl.Collator("fr", { numeric: true });
  rooms.sort((a, b) => byName.compare(a.name, b.name));
  const missingRooms = ready.roomNames
    .filter((name) => !rooms.some((r) => sameRoom(r.name, name)))
    .filter((name, i, all) => all.findIndex((n) => sameRoom(n, name)) === i)
    .sort(byName.compare);

  const people = [
    { text: t("noAccount", { count: ready.noAccount.length }), list: ready.noAccount },
    { text: t("noPhone", { count: ready.noPhone.length }), list: ready.noPhone },
  ].filter((p) => p.list.length > 0);
  const lines = [
    settings.latitude === null && t("placeNone"),
    !smsEnabled() && t("smsOff"),
    !pushEnabled() && t("pushOff"),
    !settings.lastRunAt && settings.mode !== "off" && t("neverRun"),
    ready.lessonsWithoutTeacher > 0 &&
      t("lessonsWithoutTeacher", { count: ready.lessonsWithoutTeacher }),
    ready.lessonsWithoutRoom > 0 &&
      t("lessonsWithoutRoom", { count: ready.lessonsWithoutRoom }),
  ].filter((l) => l !== false);

  return (
    <>
      <RulesPanel
        values={{
          mode: settings.mode,
          earlyMinutes: settings.earlyMinutes,
          lateMinutes: settings.lateMinutes,
          alertMinutes: settings.alertMinutes,
          autoConfirmMinutes: settings.autoConfirmMinutes,
          reminderHours: settings.reminderHours,
          justifyHours: settings.justifyHours,
        }}
      />
      <FollowedPanel
        key={settings.followedIds.join()}
        teachers={teachers}
        followed={settings.followedIds.filter((id) => staff.some((s) => s.id === id))}
      />
      <Panel title={t("ready")} action={<SettingsHelp topic="ready" />}>
        {lines.length + people.length + ready.noCivility.length === 0 ? (
          <p className="flex items-center gap-2 font-semibold">
            <CircleCheck aria-hidden className="size-5 text-[var(--state-visaed)]" />
            {t("allGood")}
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {lines.map((line) => (
              <li key={line} className="flex gap-2.5">
                <Alert />
                {line}
              </li>
            ))}
            {people.map(({ text, list }) => (
              <li key={text} className="flex gap-2.5">
                <Alert />
                <details className="min-w-0">
                  <summary className="cursor-pointer">{text}</summary>
                  <ul className="mt-1 columns-1 sm:columns-2">
                    {list.map((s) => (
                      <li key={s.id}>
                        <Link
                          href={`/staff/${s.id}`}
                          className="inline-flex min-h-9 items-center text-brand-ink underline"
                        >
                          {s.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
            {ready.noCivility.length > 0 && (
              <li className="flex gap-2.5">
                <Alert />
                <details className="min-w-0 flex-1">
                  <summary className="cursor-pointer">
                    {t("noCivility", { count: ready.noCivility.length })}
                  </summary>
                  <CivilityForm people={ready.noCivility} />
                </details>
              </li>
            )}
          </ul>
        )}
        {settings.lastRunAt && (
          <p className="mt-4 text-sm text-muted-foreground">
            {t("lastRun", {
              date: format.dateTime(settings.lastRunAt, {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: "Africa/Douala",
              }),
            })}
          </p>
        )}
      </Panel>
      <RoomsPanel rooms={rooms} missing={missingRooms} />
      <PlacePanel
        place={
          settings.latitude !== null && settings.longitude !== null
            ? { latitude: settings.latitude, longitude: settings.longitude }
            : null
        }
        radius={settings.radius}
      />
    </>
  );
}

const Alert = () => (
  <CircleAlert
    aria-hidden
    className="mt-0.5 size-5 shrink-0 text-[#8a5a00] dark:text-[#f4b740]"
  />
);
