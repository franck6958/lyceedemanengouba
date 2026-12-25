import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <div className="p-4 sm:p-6">
      <PageSkeleton />
    </div>
  );
}
