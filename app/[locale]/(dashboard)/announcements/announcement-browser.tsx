"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Megaphone, Search } from "lucide-react";
import {
  AnnouncementList,
  type AnnouncementItem,
} from "@/components/announcement-list";
import { Input } from "@/components/ui/input";
import { fold } from "@/lib/fold";
import { AnnouncementActions } from "./announcement-actions";

/** Below this, everything is in view and a search field is only clutter. */
const SEARCH_FROM = 5;

export function AnnouncementBrowser({
  announcements,
  manageable,
}: {
  announcements: AnnouncementItem[];
  /** Ids of those this account may edit or delete. */
  manageable: string[];
}) {
  const t = useTranslations("announcements");
  const [query, setQuery] = useState("");

  if (announcements.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-2xl border bg-card px-6 py-14 text-center shadow-sm">
        <span
          aria-hidden
          className="chip-lavender mb-2 grid size-14 place-items-center rounded-2xl"
        >
          <Megaphone className="size-7" />
        </span>
        <p className="font-semibold">{t("empty")}</p>
        <p className="text-sm text-muted-foreground">{t("emptyHint")}</p>
      </div>
    );
  }

  const words = fold(query).split(/\s+/).filter(Boolean);
  const matches = announcements.filter((a) => {
    const text = fold(`${a.title} ${a.body} ${a.class?.name ?? ""}`);
    return words.every((word) => text.includes(word));
  });

  return (
    <>
      {announcements.length >= SEARCH_FROM && (
        <div className="relative">
          <Search
            aria-hidden
            className="absolute top-1/2 start-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={t("search")}
            placeholder={t("search")}
            className="ps-10"
          />
        </div>
      )}
      <p role="status" className="sr-only">
        {words.length > 0 && t("count", { count: matches.length })}
      </p>
      {matches.length === 0 ? (
        <p className="rounded-2xl border bg-card px-6 py-10 text-center text-sm text-muted-foreground shadow-sm">
          {t("noMatch")}
        </p>
      ) : (
        <AnnouncementList
          // Another search starts again at the first page.
          key={words.join(" ")}
          announcements={matches}
          highlightLatest={words.length === 0}
          actions={(a) =>
            manageable.includes(a.id) && <AnnouncementActions announcement={a} />
          }
        />
      )}
    </>
  );
}
