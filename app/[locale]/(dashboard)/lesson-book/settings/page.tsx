import { getLocale, getTranslations } from "next-intl/server";
import { schoolToday } from "@/lib/attendance";
import { requireRole } from "@/lib/auth/session";
import { getSettings } from "@/lib/lesson-book/queries";
import { prisma } from "@/lib/prisma";
import {
  InspectorsPanel,
  LeadsPanel,
  RulesPanel,
  SequencesPanel,
} from "./settings-panels";
import { localName, periodName } from "@/lib/names";

const iso = (d: Date | null) => d?.toISOString().slice(0, 10) ?? "";

export default async function LessonBookSettingsPage() {
  const profile = await requireRole("super_admin", "direction");
  const [locale, t] = await Promise.all([
    getLocale(),
    getTranslations("sections"),
  ]);
  const { establishmentId } = profile;
  const [settings, terms, staff, subjects, leads, inspectors] =
    await Promise.all([
      getSettings(establishmentId),
      prisma.term.findMany({
        where: { schoolYear: { establishmentId, isCurrent: true } },
        include: {
          section: { select: { code: true } },
          sequences: { orderBy: { order: "asc" } },
        },
        orderBy: [{ section: { code: "asc" } }, { order: "asc" }],
      }),
      prisma.staff.findMany({
        where: {
          establishmentId,
          assignments: { some: { class: { schoolYear: { isCurrent: true } } } },
        },
        select: { id: true, firstName: true, lastName: true },
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      }),
      prisma.subject.findMany({
        where: { establishmentId },
        select: {
          id: true,
          nameFr: true,
          nameEn: true,
          section: { select: { code: true } },
        },
        orderBy: { nameFr: "asc" },
      }),
      prisma.subjectLead.findMany({
        where: { subject: { establishmentId } },
        include: {
          staff: { select: { firstName: true, lastName: true } },
          subject: { select: { nameFr: true, nameEn: true } },
        },
      }),
      prisma.user.findMany({
        where: { establishmentId, role: "inspecteur" },
        select: {
          id: true,
          email: true,
          displayName: true,
          inspectorAccess: true,
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);
  const name = (s: { nameFr: string; nameEn: string }) =>
    localName(s, locale);
  const today = schoolToday();
  return (
    <>
      <RulesPanel
        values={{
          trackedFrom: iso(settings.trackedFrom),
          signatureDelayHours: settings.signatureDelayHours,
          lateLessonThreshold: settings.lateLessonThreshold,
          periodMinutes: settings.periodMinutes,
        }}
      />
      <SequencesPanel
        rows={terms.flatMap((term) =>
          term.sequences.map((s) => ({
            sequenceId: s.id,
            label: `${t(term.section.code)} · ${periodName(term.name, locale)} · ${periodName(s.name, locale)}`,
            startsOn: iso(s.startsOn),
            endsOn: iso(s.endsOn),
          }))
        )}
      />
      <LeadsPanel
        staff={staff.map((s) => ({
          id: s.id,
          name: `${s.lastName} ${s.firstName}`,
        }))}
        subjects={subjects.map((s) => ({
          id: s.id,
          name: `${name(s)} (${s.section.code})`,
        }))}
        leads={leads.map((l) => ({
          staffId: l.staffId,
          subjectId: l.subjectId,
          label: `${name(l.subject)} · ${l.staff.lastName} ${l.staff.firstName}`,
        }))}
      />
      <InspectorsPanel
        today={today}
        inspectors={inspectors.map((i) => ({
          id: i.id,
          name: i.displayName ?? i.email ?? "—",
          email: i.email ?? "—",
          startsOn: iso(i.inspectorAccess?.startsOn ?? null),
          endsOn: iso(i.inspectorAccess?.endsOn ?? null),
          granted: !!i.inspectorAccess,
        }))}
      />
    </>
  );
}
