import { getLocale, getTranslations } from "next-intl/server";
import { Play } from "lucide-react";
import { ChildAvatar } from "@/components/child-links";
import { LinkPending } from "@/components/link-pending";
import { Link } from "@/i18n/navigation";
import { getPublishedTerms } from "@/lib/story";
import { periodName } from "@/lib/names";

/** Opens the latest published term in pictures. Nothing before the school has
 *  sent a report card. */
export async function StoryLink({
  child,
  tone = 0,
}: {
  child: {
    id: string;
    firstName: string;
    lastName: string;
    photoUrl: string | null;
  };
  tone?: number;
}) {
  const [t, terms, locale] = await Promise.all([
    getTranslations("story"),
    getPublishedTerms(child.id),
    getLocale(),
  ]);
  const term = terms.at(-1);
  if (!term) return null;

  return (
    <Link
      href={`/me/story?child=${child.id}&term=${term.id}`}
      className="group flex items-center gap-4 rounded-2xl bg-hero p-4 text-white shadow-md outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-[3px] focus-visible:ring-ring motion-reduce:transform-none"
    >
      <span className="shrink-0 rounded-full bg-grad-tri p-[3px]">
        <span className="block rounded-full bg-[#23185a] p-[3px]">
          <ChildAvatar child={child} tone={tone} />
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block leading-tight font-bold wrap-break-word">
          {child.firstName}
        </span>
        <span className="mt-0.5 block text-sm text-white/80">
          {t("invite", { term: periodName(term.name, locale) })}
        </span>
      </span>
      <span
        aria-hidden
        className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-[#34248a]"
      >
        <LinkPending>
          <Play className="size-5 fill-current" />
        </LinkPending>
      </span>
    </Link>
  );
}
