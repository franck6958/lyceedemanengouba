"use client";

import { useEffect, useId, useState } from "react";
import { LoaderCircle, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { navIcon } from "@/components/nav-icons";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useRouter } from "@/i18n/navigation";
import {
  SEARCH_MAX_LENGTH,
  SEARCH_MIN_LENGTH,
  type SearchHit,
} from "@/lib/search";
import { cn } from "@/lib/utils";

const DEBOUNCE_MS = 250;

const KINDS = [
  { kind: "student", icon: "students" },
  { kind: "class", icon: "classes" },
  { kind: "staff", icon: "staff" },
] as const;

type Page = { href: string; label: string; icon: string };
type Option = { key: string; href: string; icon: string; title: string; detail?: string };

/** Lower case, without accents. */
function fold(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** Header search: the user's own pages, plus school records for the staff. */
export function GlobalSearch({
  pages,
  searchRecords,
}: {
  pages: Page[];
  searchRecords: boolean;
}) {
  const t = useTranslations("search");
  const router = useRouter();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const [result, setResult] = useState<{
    query: string;
    hits: SearchHit[];
    failed: boolean;
  } | null>(null);

  const trimmed = query.trim();
  const wantsRecords = searchRecords && trimmed.length >= SEARCH_MIN_LENGTH;
  // Answers to an earlier query are never shown under the current one.
  const current = wantsRecords && result?.query === trimmed ? result : null;
  const loading = wantsRecords && !current;

  function changeOpen(next: boolean) {
    setOpen(next);
    setQuery("");
    setSelected(0);
    setResult(null);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!wantsRecords) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        if (!response.ok) throw new Error(String(response.status));
        const hits: SearchHit[] = await response.json();
        setResult({ query: trimmed, hits, failed: false });
      } catch {
        if (!controller.signal.aborted) {
          setResult({ query: trimmed, hits: [], failed: true });
        }
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed, wantsRecords]);

  const groups: { key: string; options: Option[] }[] = [
    {
      key: "pages",
      options: pages
        .filter((page) => fold(page.label).includes(fold(trimmed)))
        .map((page) => ({
          key: page.href,
          href: page.href,
          icon: page.icon,
          title: page.label,
        })),
    },
    ...KINDS.map(({ kind, icon }) => ({
      key: kind,
      options: (current?.hits ?? [])
        .filter((hit) => hit.kind === kind)
        .map((hit) => ({ ...hit, key: hit.id, icon })),
    })),
  ].filter((group) => group.options.length > 0);
  const options = groups.flatMap((group) => group.options);
  const active = Math.min(selected, options.length - 1);
  const optionId = (index: number) => `${listId}-${index}`;

  function go(option: Option) {
    changeOpen(false);
    router.push(option.href);
  }

  function move(index: number) {
    setSelected(index);
    document.getElementById(optionId(index))?.scrollIntoView({ block: "nearest" });
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (options.length === 0 || e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      move((active + 1) % options.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      move((active - 1 + options.length) % options.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(options[active]);
    }
  }

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t("open")}
        title={`${t("open")} (Ctrl+K)`}
        onClick={() => changeOpen(true)}
        className="border bg-card text-brand-ink hover:bg-brand-soft"
      >
        <Search className="size-[1.15rem]" />
      </Button>
      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogContent
          showCloseButton={false}
          aria-describedby={undefined}
          className="top-[max(1rem,12vh)] translate-y-0 gap-0 overflow-hidden p-0"
        >
          <DialogTitle className="sr-only">{t("open")}</DialogTitle>
          <div className="flex items-center gap-3 border-b px-4">
            {loading ? (
              <LoaderCircle aria-hidden className="size-4 shrink-0 animate-spin text-muted-foreground" />
            ) : (
              <Search aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            )}
            <input
              autoFocus
              role="combobox"
              aria-expanded={options.length > 0}
              aria-controls={listId}
              aria-activedescendant={active >= 0 ? optionId(active) : undefined}
              aria-label={t("open")}
              autoComplete="off"
              spellCheck={false}
              maxLength={SEARCH_MAX_LENGTH}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSelected(0);
              }}
              onKeyDown={onKeyDown}
              placeholder={t(searchRecords ? "placeholder" : "placeholderPages")}
              // 16px on phones: iOS zooms in on smaller inputs.
              className="h-13 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm"
            />
          </div>
          <div className="max-h-[min(24rem,55vh)] overflow-y-auto p-2">
            <div id={listId} role="listbox" aria-label={t("open")}>
              {groups.map((group) => (
                <div key={group.key} role="group" aria-label={t(`groups.${group.key}`)}>
                  <p aria-hidden className="eyebrow px-3 pb-1 pt-2 text-[0.68rem]">
                    {t(`groups.${group.key}`)}
                  </p>
                  {group.options.map((option) => {
                    const index = options.indexOf(option);
                    const Icon = navIcon(option.icon);
                    return (
                      <div
                        key={option.key}
                        id={optionId(index)}
                        role="option"
                        aria-selected={index === active}
                        onMouseMove={() => setSelected(index)}
                        onClick={() => go(option)}
                        className={cn(
                          "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm",
                          index === active && "bg-accent text-accent-foreground"
                        )}
                      >
                        <Icon aria-hidden className="size-4 shrink-0 text-brand-ink" />
                        <span className="min-w-0 truncate font-medium">{option.title}</span>
                        {option.detail && (
                          <span className="ml-auto max-w-[45%] shrink-0 truncate text-xs text-muted-foreground">
                            {option.detail}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
            <p role="status" className="text-center text-sm text-muted-foreground">
              {(current?.failed || (!loading && options.length === 0)) && (
                <span className="block px-3 py-6">
                  {current?.failed ? t("error") : t("empty")}
                </span>
              )}
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
