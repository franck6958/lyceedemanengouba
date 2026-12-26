"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Award, PartyPopper, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  CouncilRoomData,
  RoomRecord,
  RoomStudent,
} from "@/lib/council-room";
import { YEAR_DECISIONS } from "@/lib/report-card-fields";
import { useMark } from "./council-charts";
import { StudentFace } from "./council-room";
import { DECISION_KINDS } from "./council-student";
import { periodName } from "@/lib/names";

/** The last page: what the council decided, and who is left. */
export function CouncilSummary({
  className,
  term,
  room,
  records,
  onOpen,
  onClose,
}: {
  className: string;
  term: { name: string };
  room: CouncilRoomData;
  records: Map<string, RoomRecord>;
  onOpen: (id: string) => void;
  onClose: () => void;
}) {
  const t = useTranslations("council");
  const locale = useLocale();
  const tCard = useTranslations("reportCard");
  const format = useFormatter();
  const mark = useMark();
  const left = room.students.filter((s) => !records.get(s.id)!.council);
  const graded = room.students.filter(
    (s) => s.average !== null && s.rank !== null
  ).length;
  const figures = [
    { label: t("classAverage"), value: mark(room.classAverage) },
    {
      label: t("passRate"),
      value:
        graded > 0
          ? format.number(room.passCount / graded, {
              style: "percent",
              maximumFractionDigits: 0,
            })
          : "—",
    },
    { label: t("best"), value: mark(room.best) },
    {
      label: t("progressLabel"),
      value: `${room.students.length - left.length} / ${room.students.length}`,
    },
  ];

  const names = (students: RoomStudent[]) => (
    <ul className="flex flex-wrap gap-2">
      {students.map((s) => (
        <li key={s.id}>
          <button
            type="button"
            onClick={() => onOpen(s.id)}
            className="flex items-center gap-2 rounded-full border bg-card py-1 pe-3 ps-1 text-start text-sm font-medium outline-none transition-colors hover:bg-brand-soft focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <StudentFace
              student={s}
              className="size-7 rounded-full text-[0.65rem]"
            />
            {s.lastName} {s.firstName}
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <main className="flex-1 overflow-y-auto p-3 sm:p-6">
      <div className="mx-auto flex max-w-6xl flex-col gap-5">
        <section className="animate-in-up rounded-3xl bg-hero p-6 text-white shadow-md sm:p-8">
          <p className="text-sm text-white/75">
            {className} · {periodName(term.name, locale)}
          </p>
          <h2 className="mt-1 flex items-center gap-3 text-2xl font-bold tracking-tight sm:text-4xl">
            {left.length === 0 && (
              <PartyPopper aria-hidden className="preview-pop size-8 shrink-0" />
            )}
            {t(left.length === 0 ? "finished" : "summary")}
          </h2>
          <dl className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {figures.map(({ label, value }) => (
              <div key={label}>
                <dt className="text-sm text-white/75">{label}</dt>
                <dd className="text-3xl font-bold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        {left.length > 0 && (
          <section className="rounded-2xl border bg-card p-5 shadow-sm">
            <h3 className="mb-3 font-bold">
              {t("left", { count: left.length })}
            </h3>
            {names(left)}
          </section>
        )}

        <div className="grid items-start gap-4 md:grid-cols-2">
          {DECISION_KINDS.map(({ reward, fields }) => (
            <div key={String(reward)} className="flex flex-col gap-4">
              {fields.map((field) => {
                const students = room.students.filter(
                  (s) => records.get(s.id)!.council?.[field]
                );
                const Icon = reward ? Award : TriangleAlert;
                return (
                  <section
                    key={field}
                    className="rounded-2xl border bg-card p-5 shadow-sm"
                  >
                    <h3 className="flex items-center gap-2 font-bold">
                      <Icon
                        aria-hidden
                        className={
                          reward
                            ? "size-5 text-brand-ink"
                            : "size-5 text-destructive"
                        }
                      />
                      {tCard(`fields.${field}`)}
                      <span className="ms-auto text-lg tabular-nums">
                        {students.length}
                      </span>
                    </h3>
                    {students.length > 0 && (
                      <div className="mt-3">{names(students)}</div>
                    )}
                  </section>
                );
              })}
            </div>
          ))}
        </div>

        {room.isLastTerm && (
          <section className="rounded-2xl border bg-card p-5 shadow-sm">
            <h3 className="mb-3 font-bold">{tCard("yearDecision")}</h3>
            <dl className="grid gap-3 sm:grid-cols-4">
              {[...YEAR_DECISIONS, null].map((decision) => (
                <div key={decision ?? "none"}>
                  <dt className="text-sm text-muted-foreground">
                    {tCard(`decisions.${decision ?? "none"}`)}
                  </dt>
                  <dd className="text-2xl font-bold tabular-nums">
                    {
                      room.students.filter(
                        (s) => records.get(s.id)!.decision === decision
                      ).length
                    }
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-grad-soft p-5">
          <p className="max-w-2xl text-sm">{t("notSent")}</p>
          <Button onClick={onClose}>{t("backToClass")}</Button>
        </section>
      </div>
    </main>
  );
}
