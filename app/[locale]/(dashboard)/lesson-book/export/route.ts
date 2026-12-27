import { createElement, type ReactElement } from "react";
import { NextResponse, type NextRequest } from "next/server";
import { type DocumentProps, renderToBuffer } from "@react-pdf/renderer";
import { createFormatter, createTranslator } from "next-intl";
import { schoolToday } from "@/lib/attendance";
import { logAudit } from "@/lib/audit";
import { requireSession } from "@/lib/auth/session";
import { getActor } from "@/lib/lesson-book/actor";
import { filtersOf } from "@/lib/lesson-book/page";
import { getProgress, getRegister, getSettings } from "@/lib/lesson-book/queries";
import { canExport, hoursOf, LESSON_BOOK_ROLES } from "@/lib/lesson-book/rules";
import { getStaffMarks, getUserMarks } from "@/lib/signatures";
import { RegisterDocument } from "./register-document";

/** The register of a class on paper: signed sessions only. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ locale: string }> }
) {
  const profile = await requireSession();
  const actor = await getActor(profile);
  const filters = filtersOf(Object.fromEntries(request.nextUrl.searchParams));
  // Teachers print their own book whatever the address says.
  if (actor.role === "enseignant") filters.staffId = actor.staffId ?? "none";
  if (
    !LESSON_BOOK_ROLES.includes(actor.role) ||
    !canExport(actor, filters.staffId ?? null)
  ) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  if (!filters.classId) {
    return NextResponse.json({ error: "class_required" }, { status: 400 });
  }
  const locale = (await params).locale === "en" ? "en" : "fr";
  const [register, { lines }, settings, messages] = await Promise.all([
    getRegister(profile, locale, filters),
    getProgress(profile, locale, filters),
    getSettings(profile.establishmentId),
    import(`@/messages/${locale}.json`).then((m) => m.default),
  ]);
  if (!register) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  const [teachers, reviewers] = await Promise.all([
    getStaffMarks(register.notes.flatMap((n) => n.staffId ?? [])),
    getUserMarks(register.notes.flatMap((n) => n.visa?.byId ?? [])),
  ]);
  const t = createTranslator({ locale, messages, namespace: "lessonBook" });
  const format = createFormatter({
    locale: locale === "en" ? "en-GB" : "fr-FR",
    timeZone: "Africa/Douala",
  });
  const day = (date: Date) =>
    format.dateTime(date, {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "UTC",
    });
  const at = (date: Date) =>
    format.dateTime(date, {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  const percent = (rate: number | null) =>
    rate === null ? "—" : `${Math.round(rate * 100)} %`;
  const hours = (m: number) => String(hoursOf(m, settings.periodMinutes));

  const pdf = await renderToBuffer(
    createElement(RegisterDocument, {
      labels: {
        title: t("title"),
        class: t("class"),
        year: t("pdf.year"),
        period: t("fields.sequenceId"),
        date: t("fields.date"),
        lesson: t("pdf.lesson"),
        content: t("pdf.content"),
        homework: t("fields.homework"),
        present: t("pdf.present"),
        signature: t("pdf.signature"),
        visa: t("pdf.visa"),
        none: t("pdf.none"),
        rates: t("pdf.rates"),
        head: t("pdf.head"),
        printed: t("pdf.printed", { date: at(new Date()) }),
      },
      className: register.className,
      year: register.year,
      period: filters.sequence
        ? t("sequenceN", { n: filters.sequence })
        : t("wholeYear"),
      rows: register.notes.map((n) => ({
        id: n.id,
        date: day(n.date),
        time: n.startTime ? `${n.startTime} – ${n.endTime}` : "",
        subject: n.subject,
        teacher: n.teacher,
        module: n.module,
        lesson: n.title,
        kind: t(`kinds.${n.kind}`),
        content: n.lesson,
        steps: n.steps.map((s) => ({ label: t(`steps.${s.key}`), text: s.text })),
        homework: n.homework
          ? `${n.homework}${n.dueDate ? `\n${t("dueOn", { date: day(n.dueDate) })}` : ""}`
          : "",
        present:
          n.enrolledCount !== null && n.absentCount !== null
            ? `${n.enrolledCount - n.absentCount}/${n.enrolledCount}`
            : "—",
        signed: n.signedAt ? at(n.signedAt) : "",
        marks: (n.signedAt && n.staffId && teachers.get(n.staffId)) || {},
        visaed: n.visa
          ? {
              by: n.visa.by,
              at: at(n.visa.at),
              remark: n.visa.remark,
              marks: (n.visa.byId && reviewers.get(n.visa.byId)) || {},
            }
          : null,
      })),
      rates: lines.map((l) => ({
        subject: l.subject,
        text: [
          `${t("rates.hours")} ${percent(l.rates.hours.rate)} (${hours(l.rates.hours.done)}/${hours(l.rates.hours.due)})`,
          `${t("rates.program")} ${percent(l.rates.program.rate)} (${l.rates.program.done}/${l.rates.program.due})`,
          `${t("rates.practicals")} ${percent(l.rates.practicals.rate)}`,
          `${t("rates.attendance")} ${percent(l.rates.attendance.rate)}`,
        ].join("  ·  "),
      })),
    }) as unknown as ReactElement<DocumentProps>
  );
  await logAudit(profile, "export", "lesson_book", filters.classId, {
    ...filters,
    rows: register.notes.length,
  });
  const name = `cahier-${register.className}-${schoolToday()}`
    .normalize("NFD")
    .replace(/[^\w-]+/g, "-");
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${name}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
