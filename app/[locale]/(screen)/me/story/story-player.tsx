"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  Award,
  CalendarCheck,
  CalendarX,
  ChevronLeft,
  ChevronRight,
  Download,
  LoaderCircle,
  Pause,
  Play,
  Quote,
  RotateCcw,
  Share2,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Volume2,
  X,
} from "lucide-react";
import { StudentPhoto } from "@/components/child-links";
import { Link } from "@/i18n/navigation";
import type { CouncilField } from "@/lib/report-card-fields";
import type { Story } from "@/lib/story";
import { cn } from "@/lib/utils";
import { drawStoryImage } from "./story-image";

const FULL = 20;
/** Smaller changes are called steady. */
const STEADY = 0.25;
/** Longer texts stay longer: about the time to read them. */
const seconds = (text = "") => Math.max(6, 4 + text.length / 16);

const REWARDS: CouncilField[] = [
  "congratulations",
  "honourRoll",
  "encouragements",
];

type Page = { id: string; ground: string; time: number; content: ReactNode };

export function StoryPlayer({
  story,
  student,
  backHref,
  pdfHref,
  listenHref,
}: {
  story: Story;
  student: { firstName: string; photoUrl: string | null };
  backHref: string;
  pdfHref: string;
  listenHref: string;
}) {
  const t = useTranslations("story");
  const tCard = useTranslations("reportCard");
  const format = useFormatter();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  /** A finger on the screen holds the page, as in other stories. */
  const [held, setHeld] = useState(false);
  const [sharing, setSharing] = useState(false);

  const mark = (value: number) =>
    format.number(value, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  const { average, change, attendance, council } = story;
  const name = student.firstName;
  const band =
    average >= 14 ? "great" : average >= 12 ? "good" : average >= 10 ? "fair" : "low";
  const trend = !change
    ? null
    : Math.abs(change.value) < STEADY
      ? "steady"
      : change.value > 0
        ? "up"
        : "down";
  const cover = t("cover", { term: story.termName, name });

  const pages: Page[] = [
    {
      id: "cover",
      ground: "bg-hero",
      time: 5,
      content: (
        <>
          <div className="preview-pop rounded-full bg-grad-tri p-1.5">
            {student.photoUrl ? (
              <StudentPhoto
                src={student.photoUrl}
                className="size-40 rounded-full border-4 border-[#23185a]"
              />
            ) : (
              <span
                aria-hidden
                className="grid size-40 place-items-center rounded-full border-4 border-[#23185a] bg-grad-nav text-6xl font-bold"
              >
                {name.charAt(0).toUpperCase()}
              </span>
            )}
          </div>
          <Title>{name}</Title>
          <Pill>{story.termName}</Pill>
          <Text>{story.className}</Text>
        </>
      ),
    },
    {
      id: "average",
      ground: "story-violet",
      time: 7,
      content: (
        <>
          <Kicker>{t("average.title")}</Kicker>
          <div className="relative size-56">
            <svg aria-hidden viewBox="0 0 100 100" className="size-full -rotate-90">
              <circle cx="50" cy="50" r="43" fill="none" strokeWidth="8" className="stroke-white/20" />
              <circle
                cx="50"
                cy="50"
                r="43"
                fill="none"
                strokeWidth="8"
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray={`${(average / FULL) * 100} 100`}
                className="story-ring stroke-white"
              />
            </svg>
            <p className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-5xl font-bold tracking-tight tabular-nums">
                {mark(average)}
              </span>
              <span className="text-white/80">/ {FULL}</span>
            </p>
          </div>
          {story.mention && <Pill>{story.mention}</Pill>}
          <Text>{t(`average.${band}`)}</Text>
          {story.rank !== null && (
            <Text small>
              {t("average.rank", { rank: story.rank, size: story.classSize })}
            </Text>
          )}
        </>
      ),
    },
  ];

  if (change && trend) {
    const Icon =
      trend === "down" ? TrendingDown : trend === "up" ? TrendingUp : Sparkles;
    pages.push({
      id: "progress",
      ground: "story-teal",
      time: 7,
      content: (
        <>
          <Kicker>{t("progress.title")}</Kicker>
          <Badge icon={Icon} />
          <p className="text-5xl font-bold tracking-tight tabular-nums">
            <bdi dir="ltr">
              {change.value > 0 ? "+" : change.value < 0 ? "−" : ""}
              {mark(Math.abs(change.value))}
            </bdi>
          </p>
          <Text small>
            {t(`progress.${change.from}`, { count: Math.abs(change.value) })}
          </Text>
          <Text>{t(`progress.${trend}`)}</Text>
          <Curve values={story.curve} label={(n) => t("progress.short", { n })} mark={mark} />
        </>
      ),
    });
  }

  if (story.best.length > 0) {
    const [first, ...others] = story.best;
    pages.push({
      id: "best",
      ground: "story-gold",
      time: 7,
      content: (
        <>
          <Kicker>{t("best.title")}</Kicker>
          <Badge icon={Award} />
          <Title>{first.name}</Title>
          <p className="text-4xl font-bold tabular-nums">
            {mark(first.average)}
            <span className="text-xl font-medium text-white/80"> / {FULL}</span>
          </p>
          {others.length > 0 && (
            <SubjectList title={t("best.others")} subjects={others} mark={mark} />
          )}
        </>
      ),
    });
  }

  if (story.toImprove.length > 0) {
    pages.push({
      id: "improve",
      ground: "story-indigo",
      time: 7,
      content: (
        <>
          <Kicker>{t("improve.title")}</Kicker>
          <Badge icon={Target} />
          <SubjectList subjects={story.toImprove} mark={mark} />
          <Text>{t("improve.text")}</Text>
        </>
      ),
    });
  }

  if (attendance) {
    const { unit, total, unjustified } = attendance;
    pages.push({
      id: "attendance",
      ground: "story-teal",
      time: 6,
      content: (
        <>
          <Kicker>{t("attendance.title")}</Kicker>
          <Badge icon={total === 0 ? CalendarCheck : CalendarX} />
          <Title>{t(`attendance.${unit}`, { count: total })}</Title>
          <Text>
            {t(
              total === 0
                ? "attendance.perfect"
                : unjustified === 0
                  ? "attendance.justified"
                  : `attendance.unjustified_${unit}`,
              { count: unjustified }
            )}
          </Text>
          <Text small>{t(`attendance.since_${unit}`)}</Text>
        </>
      ),
    });
  }

  if (council) {
    pages.push({
      id: "council",
      ground: "bg-hero",
      time: seconds(council.remark),
      content: (
        <>
          <Kicker>{t("council.title")}</Kicker>
          {council.decisions.length > 0 && (
            <div className="flex flex-wrap justify-center gap-2">
              {council.decisions.map((field) => (
                <span
                  key={field}
                  className={cn(
                    "preview-pop inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 font-bold",
                    REWARDS.includes(field)
                      ? "bg-white text-[#34248a]"
                      : "bg-black/30 ring-1 ring-white/50"
                  )}
                >
                  {REWARDS.includes(field) && (
                    <Award aria-hidden className="size-4" />
                  )}
                  {tCard(`fields.${field}`)}
                </span>
              ))}
            </div>
          )}
          {council.remark && (
            <blockquote className={cn(
                "animate-in-up relative mt-3 rounded-3xl bg-white/12 px-6 pt-8 pb-6 text-start font-medium",
                // The longest remark still fits on a small phone.
                council.remark.length > 250
                  ? "text-sm leading-normal"
                  : "text-lg leading-relaxed"
              )}
            >
              <Quote
                aria-hidden
                className="absolute -top-4 start-5 size-9 fill-white text-white"
              />
              {council.remark}
            </blockquote>
          )}
          {council.yearDecision && <Pill>{council.yearDecision}</Pill>}
        </>
      ),
    });
  }

  const share = async () => {
    setSharing(true);
    try {
      const rewards = (council?.decisions ?? []).filter((d) =>
        REWARDS.includes(d)
      );
      const blob = await drawStoryImage({
        name,
        term: story.termName,
        school: t("school"),
        average: mark(average),
        mention: story.mention,
        lines: [
          ...(rewards.length > 0
            ? [rewards.map((d) => tCard(`fields.${d}`)).join(" · ")]
            : []),
          ...(story.best[0]
            ? [t("share.best", { subject: story.best[0].name })]
            : []),
          ...(trend === "up" && change
            ? [t("share.up", { value: mark(change.value) })]
            : []),
        ],
        footer: t("share.footer"),
      });
      if (!blob) throw new Error("no_image");
      const file = new File([blob], `${t("share.file")}.png`, {
        type: "image/png",
      });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
    } catch (error) {
      // Closing the share sheet is not a failure.
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        toast.error(t("share.error"));
      }
    } finally {
      setSharing(false);
    }
  };

  const action =
    "flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-5 font-bold outline-none transition-opacity hover:opacity-90 focus-visible:ring-[3px] focus-visible:ring-white disabled:opacity-60";
  pages.push({
    id: "end",
    ground: "story-violet",
    time: 0,
    content: (
      <>
        <div className="[@media(max-height:700px)]:hidden">
          <Badge icon={Sparkles} />
        </div>
        <Title>{t(`end.${band === "low" ? "support" : "bravo"}`, { name })}</Title>
        <Text>{t("end.text")}</Text>
        <div className="pointer-events-auto flex w-full max-w-xs flex-col gap-3">
          <button
            type="button"
            disabled={sharing}
            onClick={() => void share()}
            className={cn(action, "bg-white text-[#34248a]")}
          >
            {sharing ? (
              <LoaderCircle aria-hidden className="size-5 animate-spin" />
            ) : (
              <Share2 aria-hidden className="size-5" />
            )}
            {t("share.button")}
          </button>
          <Link
            href={listenHref}
            className={cn(action, "bg-white/15 ring-1 ring-white/40")}
          >
            <Volume2 aria-hidden className="size-5" />
            {t("end.listen")}
          </Link>
          <a
            href={pdfHref}
            target="_blank"
            rel="noreferrer"
            className={cn(action, "bg-white/15 ring-1 ring-white/40")}
          >
            <Download aria-hidden className="size-5" />
            {t("end.pdf")}
          </a>
          <button
            type="button"
            onClick={() => {
              setPaused(false);
              setIndex(0);
            }}
            className={cn(action, "min-h-11")}
          >
            <RotateCcw aria-hidden className="size-4" />
            {t("end.again")}
          </button>
        </div>
        <Text small>{t("share.privacy")}</Text>
      </>
    ),
  });

  const last = pages.length - 1;
  const page = pages[index];
  const go = (by: number) =>
    setIndex((i) => Math.min(last, Math.max(0, i + by)));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const [back, forward] =
        document.documentElement.dir === "rtl"
          ? ["ArrowRight", "ArrowLeft"]
          : ["ArrowLeft", "ArrowRight"];
      if (e.key === forward) {
        setIndex((i) => Math.min(last, i + 1));
      } else if (e.key === back) {
        setIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [last]);

  const stopped = paused || held;
  const zone =
    "absolute inset-y-0 z-10 outline-none focus-visible:ring-[3px] focus-visible:ring-white focus-visible:ring-inset";
  const hold = {
    onPointerDown: () => setHeld(true),
    onPointerUp: () => setHeld(false),
    onPointerLeave: () => setHeld(false),
    onPointerCancel: () => setHeld(false),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };

  return (
    <main className="grid h-dvh place-items-center overflow-hidden bg-[#16122e] text-white select-none">
      <h1 className="sr-only">{cover}</h1>
      <div
        className={cn(
          "relative flex h-dvh w-full flex-col overflow-hidden transition-colors sm:aspect-[9/16] sm:h-[min(94dvh,56rem)] sm:w-auto sm:rounded-3xl sm:shadow-2xl",
          page.ground
        )}
      >
        <div className="relative z-20 px-3 pt-3">
          <div aria-hidden className="flex gap-1">
            {pages.map(({ id, time }, i) => (
              <span key={id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30">
                <span
                  key={i === index ? "playing" : "still"}
                  className={cn(
                    "story-bar block h-full origin-left rounded-full bg-white",
                    i > index && "scale-x-0",
                    i === index && time > 0 && "story-time"
                  )}
                  style={
                    i === index && time > 0
                      ? {
                          animationDuration: `${time}s`,
                          animationPlayState: stopped ? "paused" : "running",
                        }
                      : undefined
                  }
                  onAnimationEnd={() => go(1)}
                />
              </span>
            ))}
          </div>
          <div className="mt-2 flex items-center justify-between">
            <p className="ps-1 text-sm font-semibold tabular-nums">
              {t("page", { n: index + 1, total: pages.length })}
            </p>
            <div className="flex">
              <button
                type="button"
                aria-label={t(paused ? "play" : "pause")}
                title={t(paused ? "play" : "pause")}
                onClick={() => setPaused(!paused)}
                className="grid size-11 place-items-center rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-white"
              >
                {paused ? (
                  <Play className="size-5 fill-current" />
                ) : (
                  <Pause className="size-5 fill-current" />
                )}
              </button>
              <Link
                href={backHref}
                aria-label={t("close")}
                title={t("close")}
                className="grid size-11 place-items-center rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-white"
              >
                <X className="size-6" />
              </Link>
            </div>
          </div>
        </div>

        <div
          key={page.id}
          aria-live="polite"
          className="story-page pointer-events-none relative z-20 flex min-h-0 flex-1 flex-col items-center gap-5 overflow-y-auto px-7 pb-10 [@media(max-height:700px)]:gap-4 [@media(max-height:700px)]:pb-4 text-center before:mt-auto after:mb-auto"
        >
          {page.content}
        </div>

        <button
          type="button"
          aria-label={t("previous")}
          disabled={index === 0}
          onClick={() => go(-1)}
          className={cn(zone, "start-0 w-1/3")}
          {...hold}
        />
        <button
          type="button"
          aria-label={t("next")}
          disabled={index === last}
          onClick={() => go(1)}
          className={cn(zone, "end-0 w-2/3")}
          {...hold}
        />
        {/* On a computer, nothing says that the page can be clicked. */}
        {index > 0 && (
          <ChevronLeft aria-hidden className="pointer-events-none absolute top-1/2 start-1 z-10 size-7 text-white/60 max-sm:hidden" />
        )}
        {index < last && (
          <ChevronRight aria-hidden className="pointer-events-none absolute top-1/2 end-1 z-10 size-7 text-white/60 max-sm:hidden" />
        )}
      </div>
    </main>
  );
}

function Kicker({ children }: { children: ReactNode }) {
  return (
    <p className="animate-in-up text-lg font-semibold text-white/85">{children}</p>
  );
}

function Title({ children }: { children: ReactNode }) {
  return (
    <h2 className="animate-in-up max-w-full text-3xl leading-tight font-bold tracking-tight text-balance wrap-break-word">
      {children}
    </h2>
  );
}

function Text({ children, small }: { children: ReactNode; small?: boolean }) {
  return (
    <p
      className={cn(
        "animate-in-up max-w-sm text-balance",
        small ? "text-sm text-white/80" : "text-lg font-medium"
      )}
    >
      {children}
    </p>
  );
}

function Pill({ children }: { children: ReactNode }) {
  return (
    <span className="preview-pop rounded-full bg-white px-5 py-1.5 text-lg font-bold text-[#34248a]">
      {children}
    </span>
  );
}

function Badge({ icon: Icon }: { icon: typeof Award }) {
  return (
    <span
      aria-hidden
      className="preview-pop grid size-24 shrink-0 place-items-center rounded-full bg-white/15 ring-1 ring-white/30"
    >
      <Icon className="size-11" />
    </span>
  );
}

function SubjectList({
  title,
  subjects,
  mark,
}: {
  title?: string;
  subjects: Story["best"];
  mark: (value: number) => string;
}) {
  return (
    <div className="animate-in-up w-full max-w-sm">
      {title && <p className="mb-2 text-sm text-white/80">{title}</p>}
      <ul className="flex flex-col gap-2">
        {subjects.map((s) => (
          <li
            key={s.name}
            className="flex items-center justify-between gap-4 rounded-2xl bg-white/12 px-4 py-3 text-start font-semibold"
          >
            <span className="min-w-0 wrap-break-word">{s.name}</span>
            <span className="tabular-nums">{mark(s.average)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Averages by sequence, out of 20; the first and the last are written. */
function Curve({
  values,
  label,
  mark,
}: {
  values: (number | null)[];
  label: (n: number) => string;
  mark: (value: number) => string;
}) {
  const points = values.flatMap((value, i) =>
    value === null
      ? []
      : [
          {
            i,
            value,
            x: values.length === 1 ? 150 : 24 + (i * 252) / (values.length - 1),
            y: 26 + (1 - value / FULL) * 78,
          },
        ]
  );
  if (points.length < 2) return null;
  const ends = [points[0], points.at(-1)!];
  return (
    <figure className="w-full max-w-sm">
      <svg aria-hidden viewBox="0 0 300 130" className="w-full">
        <line x1="8" x2="292" y1="65" y2="65" strokeDasharray="4 5" className="stroke-white/35" />
        <text x="8" y="61" className="fill-white/75 text-[10px]">
          10
        </text>
        <polyline
          points={points.map(({ x, y }) => `${x},${y}`).join(" ")}
          pathLength={1}
          fill="none"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="council-line stroke-white"
        />
        {points.map(({ i, x, y }) => (
          <g key={i}>
            <circle cx={x} cy={y} r="4.5" className="fill-white" />
            <text x={x} y="124" textAnchor="middle" className="fill-white/80 text-[10px]">
              {label(i + 1)}
            </text>
          </g>
        ))}
        {ends.map(({ i, value, x, y }) => (
          <text key={i} x={x} y={y - 11} textAnchor="middle" className="fill-white text-[13px] font-bold">
            {mark(value)}
          </text>
        ))}
      </svg>
      <figcaption className="sr-only">
        {points.map(({ i, value }) => `${label(i + 1)} : ${mark(value)}`).join(", ")}
      </figcaption>
    </figure>
  );
}
