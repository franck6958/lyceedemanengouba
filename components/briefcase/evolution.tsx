import { useFormatter, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

type Point = { id: string; name: string; score: number };

const MAX = 20;
/** Smaller, half a point would look like a leap. */
const MIN_SPAN = 8;

/** The part of the scale shown: around the grades, inside 0–20. */
function scaleOf(scores: number[]) {
  const low = Math.min(...scores);
  const high = Math.max(...scores);
  const span = Math.max(MIN_SPAN, high - low + 2);
  const from = Math.min(MAX - span, Math.max(0, (low + high - span) / 2));
  return (score: number) => 1 - (score - Math.max(0, from)) / Math.min(MAX, span);
}

/** The child's grades in one subject, from the first evaluation to this one. */
export function Evolution({ points }: { points: Point[] }) {
  const t = useTranslations("exams");
  const format = useFormatter();
  const score = (n: number) => format.number(n, { maximumFractionDigits: 2 });
  if (points.length === 0) return null;
  const last = points.at(-1)!;
  const before = points.at(-2);
  const gain = before ? Math.round((last.score - before.score) * 100) / 100 : null;
  const y = scaleOf(points.map((p) => p.score));
  // Each point stands in the middle of its column.
  const at = points.map((p, i) => ({
    ...p,
    x: ((i + 0.5) / points.length) * 100,
    y: y(p.score) * 100,
  }));

  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold">{t("evolution")}</h2>
        {gain !== null && (
          <span
            className={cn(
              "rounded-full px-3 py-1 text-xs font-bold text-foreground!",
              gain > 0 ? "chip-mint" : "bg-muted"
            )}
          >
            {gain === 0
              ? t("steady")
              : t("gain", {
                  sign: gain > 0 ? "+" : "−",
                  value: score(Math.abs(gain)),
                  count: Math.abs(gain),
                })}
          </span>
        )}
      </div>
      {points.length === 1 ? (
        <p className="text-muted-foreground">{t("firstGrade")}</p>
      ) : (
        <figure>
          {/* Time runs the same way in every language, like the digits. */}
          <div dir="ltr" aria-hidden>
            <div className="relative mt-6 mb-3 h-20">
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="absolute inset-0 size-full overflow-visible text-brand-ink"
              >
                <polyline
                  points={at.map((p) => `${p.x},${p.y}`).join(" ")}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.5}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
              {at.map((p) => (
                <span
                  key={p.id}
                  className="absolute"
                  style={{ left: `${p.x}%`, top: `${p.y}%` }}
                >
                  <span className="absolute size-3 -translate-1/2 rounded-full bg-brand-ink ring-2 ring-card" />
                  <span className="absolute -translate-x-1/2 -translate-y-[1.9rem] font-bold tabular-nums">
                    {score(p.score)}
                  </span>
                </span>
              ))}
            </div>
            <div className="flex">
              {points.map((p) => (
                <span
                  key={p.id}
                  dir="auto"
                  className="min-w-0 flex-1 px-0.5 text-center text-xs text-muted-foreground wrap-anywhere"
                >
                  {p.name}
                </span>
              ))}
            </div>
          </div>
          <figcaption className="sr-only">
            {points.map((p) => `${p.name} : ${score(p.score)}/20`).join(", ")}
          </figcaption>
        </figure>
      )}
    </section>
  );
}
