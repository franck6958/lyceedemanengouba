"use client";

import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import type { RoomStudent } from "@/lib/council-room";

/** Marks are out of 20; the pass mark is half of it. */
const FULL = 20;
const PASS = 10;

export function useMark() {
  const format = useFormatter();
  return (value: number | null) =>
    value === null
      ? "—"
      : format.number(value, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
}

const W = 480;
const H = 220;
const LEFT = 26;
const RIGHT = 48;
const TOP = 10;
const BOTTOM = 24;

/** The student's averages through the year, against those of the class. */
export function ProgressChart({
  student,
  classCurve,
}: {
  student: RoomStudent;
  classCurve: (number | null)[];
}) {
  const t = useTranslations("council");
  const mark = useMark();
  const [hovered, setHovered] = useState<number | null>(null);
  const count = classCurve.length;
  const x = (i: number) =>
    count === 1
      ? (LEFT + W - RIGHT) / 2
      : LEFT + 14 + (i * (W - LEFT - RIGHT - 14)) / (count - 1);
  const y = (value: number) => TOP + (1 - value / FULL) * (H - TOP - BOTTOM);
  const points = (values: (number | null)[]) =>
    values.flatMap((value, i) => (value === null ? [] : [{ i, value }]));
  const own = points(student.curve);
  const others = points(classCurve);
  const line = (list: { i: number; value: number }[]) =>
    list.map(({ i, value }) => `${x(i)},${y(value)}`).join(" ");
  const last = own.at(-1);
  const lastOther = others.at(-1);
  // Two values too close to each other: only the student's is written.
  const showOther =
    lastOther &&
    (!last || last.i !== lastOther.i || Math.abs(y(last.value) - y(lastOther.value)) > 14);
  const sequence = (i: number) => t("sequence", { n: i + 1 });

  return (
    <figure className="flex min-w-0 flex-col">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="font-bold tracking-tight">{t("progress")}</h2>
        <span className="flex gap-3 text-xs text-muted-foreground">
          {hovered === null ? (
            <>
              <Key className="bg-brand-ink">{t("student")}</Key>
              <Key className="bg-muted-foreground/60">{t("class")}</Key>
            </>
          ) : (
            <span className="font-semibold text-foreground tabular-nums">
              {sequence(hovered)} · {t("student")}{" "}
              {mark(student.curve[hovered])} · {t("class")}{" "}
              {mark(classCurve[hovered])}
            </span>
          )}
        </span>
      </figcaption>
      <svg
        aria-hidden
        viewBox={`0 0 ${W} ${H}`}
        className="my-auto h-auto w-full pt-1"
        onPointerLeave={() => setHovered(null)}
      >
        {[0, PASS, FULL].map((value) => (
          <g key={value}>
            <line
              x1={LEFT}
              x2={W - RIGHT + 8}
              y1={y(value)}
              y2={y(value)}
              className="stroke-border"
              strokeDasharray={value === PASS ? "4 4" : undefined}
            />
            <text
              x={LEFT - 6}
              y={y(value) + 4}
              textAnchor="end"
              className="fill-muted-foreground text-[11px]"
            >
              {value}
            </text>
          </g>
        ))}
        {classCurve.map((_, i) => (
          <text
            key={i}
            x={x(i)}
            y={H - 6}
            textAnchor="middle"
            className="fill-muted-foreground text-[11px]"
          >
            {sequence(i)}
          </text>
        ))}
        {hovered !== null && (
          <line
            x1={x(hovered)}
            x2={x(hovered)}
            y1={TOP}
            y2={H - BOTTOM}
            className="stroke-muted-foreground/40"
          />
        )}
        <polyline
          points={line(others)}
          fill="none"
          strokeWidth={2}
          className="stroke-muted-foreground/60"
        />
        {others.map(({ i, value }) => (
          <circle
            key={i}
            cx={x(i)}
            cy={y(value)}
            r={3}
            className="fill-muted-foreground stroke-card"
          />
        ))}
        <polyline
          points={line(own)}
          pathLength={1}
          fill="none"
          strokeWidth={2.5}
          strokeLinejoin="round"
          strokeLinecap="round"
          className="council-line stroke-brand-ink"
        />
        {own.map(({ i, value }) => (
          <circle
            key={i}
            cx={x(i)}
            cy={y(value)}
            r={5}
            strokeWidth={2}
            className="fill-brand-ink stroke-card"
          />
        ))}
        {last && (
          <text
            x={x(last.i) + 11}
            y={y(last.value) + 4}
            className="fill-foreground text-[13px] font-bold"
          >
            {mark(last.value)}
          </text>
        )}
        {showOther && (
          <text
            x={x(lastOther.i) + 11}
            y={y(lastOther.value) + 4}
            className="fill-muted-foreground text-[11px]"
          >
            {mark(lastOther.value)}
          </text>
        )}
        {classCurve.map((_, i) => {
          const width = (W - LEFT - RIGHT) / count;
          return (
            <rect
              key={i}
              x={x(i) - width / 2}
              y={0}
              width={width}
              height={H}
              fill="transparent"
              onPointerEnter={() => setHovered(i)}
            />
          );
        })}
      </svg>
      <table className="sr-only">
        <caption>{t("progress")}</caption>
        <tbody>
          {classCurve.map((average, i) => (
            <tr key={i}>
              <th scope="row">{sequence(i)}</th>
              <td>
                {t("student")} {mark(student.curve[i])}
              </td>
              <td>
                {t("class")} {mark(average)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

function Key({
  className,
  children,
}: {
  className: string;
  children: React.ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className={`h-1 w-4 rounded-full ${className}`} />
      {children}
    </span>
  );
}

/** Every subject from the best to the weakest; the mark is the class average. */
export function SubjectBars({
  student,
  classSubjects,
}: {
  student: RoomStudent;
  classSubjects: Record<string, number | null>;
}) {
  const t = useTranslations("council");
  const mark = useMark();
  const subjects = [...student.subjects].sort(
    (a, b) => (b.average ?? -1) - (a.average ?? -1)
  );
  return (
    <div className="flex min-w-0 flex-col">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="font-bold tracking-tight">{t("subjects")}</h2>
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <span aria-hidden className="h-3.5 w-0.5 bg-foreground" />
          {t("classAverage")}
        </span>
      </div>
      <ul className="flex flex-1 flex-col justify-between gap-1.5">
        {subjects.map(({ id, name, average }, i) => {
          const others = classSubjects[id] ?? null;
          return (
            <li
              key={id}
              title={`${name} : ${mark(average)} · ${t("class")} ${mark(others)}`}
              className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)_3rem] 2xl:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_3rem] items-center gap-3 text-sm"
            >
              <span className="truncate">{name}</span>
              <span className="relative h-2.5 rounded-full bg-muted">
                {average !== null && (
                  <span
                    className="preview-bar absolute inset-y-0 start-0 rounded-full bg-brand-ink"
                    style={{
                      width: `${(average / FULL) * 100}%`,
                      animationDelay: `${i * 30}ms`,
                    }}
                  />
                )}
                {others !== null && (
                  <span
                    aria-hidden
                    className="absolute -inset-y-1 w-0.5 bg-foreground ring-1 ring-card"
                    style={{ insetInlineStart: `${(others / FULL) * 100}%` }}
                  />
                )}
              </span>
              <span className="text-end font-bold tabular-nums">
                {mark(average)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
