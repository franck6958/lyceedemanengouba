import { useTranslations } from "next-intl";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

function Announce() {
  const t = useTranslations("common");
  return (
    <p role="status" className="sr-only">
      {t("loading")}
    </p>
  );
}

export function ThreadListSkeleton() {
  return (
    <div data-loading className="loading-sheen flex min-h-0 flex-1 flex-col">
      <Announce />
      <div className="flex flex-col gap-4 border-b p-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-7 w-36 rounded-full" />
          <Skeleton className="size-10 rounded-full" />
        </div>
        <Skeleton className="h-11 rounded-full" />
      </div>
      {["w-32", "w-40", "w-28", "w-36", "w-44", "w-32"].map((width, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3.5">
          <Skeleton className="size-12 shrink-0 rounded-full" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Skeleton className={cn("h-3.5 rounded-full", width)} />
            <Skeleton className="h-3 w-full rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ConversationSkeleton() {
  return (
    <div data-loading className="loading-sheen flex min-h-0 flex-1 flex-col">
      <Announce />
      <div className="flex items-center gap-3 border-b px-4 py-3">
        <Skeleton className="size-11 rounded-full" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-4 w-40 rounded-full" />
          <Skeleton className="h-3 w-24 rounded-full" />
        </div>
      </div>
      <div className="flex flex-1 flex-col justify-end gap-3 overflow-hidden bg-background p-4 sm:p-6">
        {[
          "h-14 w-3/5",
          "h-10 w-2/5",
          "h-16 w-1/2 self-end",
          "h-10 w-1/3 self-end",
          "h-20 w-3/5",
          "h-12 w-2/5 self-end",
        ].map((shape, i) => (
          <Skeleton key={i} className={cn("rounded-2xl", shape)} />
        ))}
      </div>
      <div className="border-t p-3">
        <Skeleton className="h-12 rounded-3xl" />
      </div>
    </div>
  );
}
