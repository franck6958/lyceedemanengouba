import { PageSkeleton } from "@/components/page-skeleton";

// Instant fallback shown while any dashboard route streams its server data.
export default function Loading() {
  return <PageSkeleton />;
}
