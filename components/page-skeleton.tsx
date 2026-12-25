import { useTranslations } from "next-intl";
import { Skeleton } from "@/components/ui/skeleton";
import { EMBLEM } from "@/lib/emblem";
import { cn } from "@/lib/utils";

/*
 * What `loading.tsx` files show at once while a page's data loads. Each one has
 * the shape of the page it stands for, so that nothing jumps when it arrives.
 */

const PANEL = "rounded-2xl border bg-card shadow-sm";

/** The crest, drawing itself over and over. */
function DrawnCrest({ className }: { className?: string }) {
  const line = {
    pathLength: 1,
    fill: "none",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    className: "crest-line",
  } as const;
  return (
    <svg viewBox="222 146 604 486" aria-hidden className={className}>
      <path
        {...line}
        d={EMBLEM.mountain}
        stroke="var(--primary)"
        strokeWidth="14"
      />
      <path {...line} d={EMBLEM.roof} stroke="var(--mint)" strokeWidth="12" />
      <path {...line} d={EMBLEM.wall} stroke="var(--aqua)" strokeWidth="12" />
      <path
        d={EMBLEM.star}
        transform="translate(22.5 -7)"
        fill="#fcd116"
        className="crest-star"
      />
    </svg>
  );
}

/** Around every loading screen: the light crossing it, and its announcement. */
export function LoadingScreen({ children }: { children: React.ReactNode }) {
  const t = useTranslations("common");
  return (
    // data-loading also starts the progress line at the top of the screen.
    <div data-loading className="loading-sheen flex flex-col gap-6">
      <p role="status" className="sr-only">
        {t("loading")}
      </p>
      {children}
    </div>
  );
}

/** Stands for the coloured title at the top of most pages. */
function Banner() {
  const t = useTranslations("common");
  return (
    <div className="flex items-center gap-5 rounded-2xl border bg-grad-soft px-6 py-5">
      <DrawnCrest className="h-16 w-auto shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-2.5">
        <Skeleton className="h-7 w-52 max-w-full rounded-full" />
        <div className="grid grid-cols-[minmax(0,1fr)] items-center *:col-start-1 *:row-start-1">
          <Skeleton className="loading-early h-4 w-72 max-w-full rounded-full" />
          <p className="loading-late text-sm text-muted-foreground">
            {t("loadingSlow")}
          </p>
        </div>
      </div>
    </div>
  );
}

function Rows({ count }: { count: number }) {
  return (
    <div className={cn(PANEL, "divide-y")}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-3.5 sm:px-6">
          <Skeleton className="size-10 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            {/* Uneven, like real names */}
            <Skeleton
              className={cn(
                "h-3.5 rounded-full",
                ["w-44", "w-56", "w-36", "w-48"][i % 4]
              )}
            />
            <Skeleton className="h-3 w-24 rounded-full" />
          </div>
          <Skeleton className="hidden h-6 w-24 rounded-full sm:block" />
        </div>
      ))}
    </div>
  );
}

function Tiles({ count, className }: { count: number; className: string }) {
  return (
    <div className={cn("grid gap-3", className)}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={cn(PANEL, "flex items-center gap-3 p-4")}>
          <Skeleton className="size-10 shrink-0 rounded-xl" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Skeleton className="h-3 w-20 max-w-full rounded-full" />
            <Skeleton className="h-5 w-14 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

function Toolbar() {
  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <Skeleton className="h-11 flex-1 rounded-xl sm:max-w-sm" />
      <Skeleton className="h-11 rounded-xl sm:w-60" />
    </div>
  );
}

/** Any page: its title and a list. */
export function PageSkeleton() {
  return (
    <LoadingScreen>
      <Banner />
      <Rows count={6} />
    </LoadingScreen>
  );
}

/** A long list to fill in: the roll call, the grades of a class. */
export function TableSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <LoadingScreen>
      <Banner />
      <Rows count={rows} />
    </LoadingScreen>
  );
}

/** The home page: the greeting, the figures, then two columns. */
export function HomeSkeleton() {
  return (
    <LoadingScreen>
      <Banner />
      <Tiles count={4} className="grid-cols-2 lg:grid-cols-4" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Rows count={3} />
        <Rows count={3} />
      </div>
    </LoadingScreen>
  );
}

/** The students page: a search, then one card per class. */
export function CardsSkeleton() {
  return (
    <LoadingScreen>
      <Banner />
      <Toolbar />
      <Tiles count={9} className="sm:grid-cols-2 xl:grid-cols-3" />
    </LoadingScreen>
  );
}

/** The accounts page: a search, then the table. */
export function SearchListSkeleton() {
  return (
    <LoadingScreen>
      <Banner />
      <Toolbar />
      <Rows count={8} />
    </LoadingScreen>
  );
}

/** The statistics page: the figures, then the bars. */
export function StatsSkeleton() {
  return (
    <LoadingScreen>
      <Banner />
      <Tiles count={5} className="grid-cols-2 sm:grid-cols-3 lg:grid-cols-5" />
      <div className="grid gap-6 lg:grid-cols-2">
        {[0, 1].map((card) => (
          <div key={card} className={cn(PANEL, "flex flex-col gap-5 p-6")}>
            {["w-3/4", "w-1/2", "w-2/3", "w-5/6", "w-3/5"].map((width) => (
              <div key={width} className="flex flex-col gap-2">
                <Skeleton className="h-3 w-28 rounded-full" />
                <Skeleton className={cn("h-2.5 rounded-full", width)} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </LoadingScreen>
  );
}
