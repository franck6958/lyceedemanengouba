import { LoadingScreen } from "@/components/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <LoadingScreen>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex flex-col gap-2.5">
          <Skeleton className="h-8 w-64 max-w-full rounded-full" />
          <Skeleton className="h-4 w-80 max-w-full rounded-full" />
        </div>
        <Skeleton className="h-11 rounded-full sm:w-48" />
      </div>
      <div className="grid gap-3 rounded-2xl border bg-card p-3 shadow-sm sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_14rem_10rem_9rem]">
        <Skeleton className="h-11 rounded-[0.875rem]" />
        <Skeleton className="h-11 rounded-[0.875rem]" />
        <Skeleton className="h-11 rounded-[0.875rem] max-lg:hidden" />
        <Skeleton className="h-11 rounded-[0.875rem] max-lg:hidden" />
      </div>
      <div className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div className="h-11 bg-table-head max-md:hidden" />
        {["w-44", "w-56", "w-36", "w-48", "w-40", "w-52"].map((width) => (
          <div
            key={width}
            className="flex h-[4.5rem] items-center gap-4 px-4 max-md:h-24"
          >
            <Skeleton className="size-11 shrink-0 rounded-2xl" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Skeleton className={`h-3.5 max-w-full rounded-full ${width}`} />
              <Skeleton className="h-3 w-32 rounded-full" />
            </div>
            <Skeleton className="h-6 w-32 rounded-full max-md:hidden" />
            <Skeleton className="h-4 w-36 rounded-full max-md:hidden" />
            <Skeleton className="size-8 rounded-full" />
          </div>
        ))}
      </div>
    </LoadingScreen>
  );
}
