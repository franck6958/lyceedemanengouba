import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div data-loading className="flex min-h-dvh flex-col gap-4 p-4">
      <Skeleton className="h-12 rounded-2xl" />
      <Skeleton className="h-[45dvh] rounded-3xl lg:h-[70dvh]" />
      <Skeleton className="h-24 rounded-2xl" />
    </div>
  );
}
