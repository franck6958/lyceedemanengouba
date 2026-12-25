import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div
      data-loading
      className="flex min-h-dvh flex-col gap-4 p-4 lg:h-dvh lg:p-5"
    >
      <Skeleton className="h-12 rounded-2xl" />
      <div className="grid flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(22rem,27rem)]">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-44 rounded-3xl" />
          <Skeleton className="min-h-60 flex-1 rounded-2xl" />
        </div>
        <Skeleton className="min-h-80 rounded-2xl" />
      </div>
    </div>
  );
}
