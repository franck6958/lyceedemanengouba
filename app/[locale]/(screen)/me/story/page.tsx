import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { resolvePortalContext } from "@/lib/portal";
import { getPublishedTerms, getStory } from "@/lib/story";
import { StoryPlayer } from "./story-player";
import { toLocale } from "@/i18n/routing";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("story");
  return { title: t("title") };
}

export default async function StoryPage({
  searchParams,
}: {
  searchParams: Promise<{ child?: string; term?: string }>;
}) {
  const profile = await requireRole("eleve", "parent");
  const [{ child, term }, locale] = await Promise.all([
    searchParams,
    getLocale(),
  ]);
  // Only the user's own record, or their children's.
  const { active } = await resolvePortalContext(profile, child);
  const termId =
    active && (term ?? (await getPublishedTerms(active.id)).at(-1)?.id);
  const story =
    active && termId
      ? await getStory(active.id, termId, toLocale(locale))
      : null;
  // Not sent yet, or without grades: the results page says what there is.
  if (!active || !termId || !story) {
    return redirect({
      href: active ? `/me/results?child=${active.id}` : "/me/results",
      locale,
    });
  }

  return (
    <StoryPlayer
      story={story}
      student={{
        firstName: active.firstName,
        photoUrl: active.photoUrl,
      }}
      backHref={`/me/results?child=${active.id}`}
      pdfHref={`/students/${active.id}/report-card?termId=${termId}`}
      listenHref={`/me/results/listen?term=${termId}&child=${active.id}`}
    />
  );
}
