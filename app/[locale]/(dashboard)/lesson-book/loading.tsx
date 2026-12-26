import { useTranslations } from "next-intl";
import { Skeleton } from "@/components/ui/skeleton";

/** The title and the tabs stay: only the list is on its way. */
export default function Loading() {
  const t = useTranslations("common");
  return (
    <div data-loading className="flex flex-col gap-4">
      <p role="status" className="sr-only">
        {t("loading")}
      </p>
      <Skeleton className="h-11 w-64 max-w-full rounded-xl" />
      {[0, 1, 2, 3, 4].map((i) => (
        <Skeleton key={i} className="h-20 rounded-2xl" />
      ))}
    </div>
  );
}
