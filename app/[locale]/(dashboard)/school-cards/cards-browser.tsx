"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { CircleCheck, Download, LoaderCircle, TriangleAlert } from "lucide-react";
import { Pager, SearchField, usePaged } from "@/components/pager";
import { SchoolCard } from "@/components/school-card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Link, useRouter } from "@/i18n/navigation";
import { fold } from "@/lib/fold";
import type { SchoolCard as Card } from "@/lib/school-card";
import { ClassOptions } from "../students/student-dialog";
import type { ClassOption } from "../students/students-browser";

/** The cards of one class, and what is missing on them before printing. */
export function CardsBrowser({
  classes,
  classId,
  cards,
  canDownload,
  canComplete,
}: {
  classes: ClassOption[];
  classId: string;
  cards: Card[];
  canDownload: boolean;
  /** May open the student's record and fill in what is missing. */
  canComplete: boolean;
}) {
  const t = useTranslations("schoolCards");
  const tStudents = useTranslations("students");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [query, setQuery] = useState("");
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [checking, setChecking] = useState(false);

  const incomplete = cards.filter((card) => card.missing.length > 0);
  const complete = cards.length - incomplete.length;
  const words = fold(query).split(/\s+/).filter(Boolean);
  const found = (onlyMissing ? incomplete : cards).filter((card) => {
    const text = fold(`${card.lastName} ${card.firstName} ${card.matricule}`);
    return words.every((word) => text.includes(word));
  });
  const { rows, toFirstPage, pager } = usePaged(found);

  const missingText = (card: Card) =>
    t("missing", {
      fields: card.missing.map((field) => t(`fields.${field}`)).join(", "),
    });
  const pdf = `/school-cards/${classId}/pdf`;
  const downloadLink = (
    href: string,
    label: string,
    variant?: "outline"
  ) => (
    <Button asChild variant={variant}>
      {/* Download endpoint (route handler), not a page. */}
      <a href={href} download onClick={() => setChecking(false)}>
        <Download aria-hidden className="size-4" />
        {label}
      </a>
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <Select
          value={classId}
          onValueChange={(id) =>
            startTransition(() => router.push(`/school-cards?class=${id}`))
          }
        >
          <SelectTrigger
            aria-label={tStudents("class")}
            className="w-full data-[size=default]:h-11 md:w-60"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <ClassOptions classes={classes} />
          </SelectContent>
        </Select>
        <SearchField
          label={tStudents("search")}
          value={query}
          onChange={(value) => {
            setQuery(value);
            toFirstPage();
          }}
        />
        {isPending && (
          <LoaderCircle
            aria-label={tCommon("loading")}
            className="size-5 animate-spin text-brand-ink"
          />
        )}
        {canDownload && cards.length > 0 && (
          <div className="flex md:ml-auto [&>*]:flex-1">
            {incomplete.length === 0 ? (
              downloadLink(pdf, t("download"))
            ) : (
              <Button onClick={() => setChecking(true)}>
                <Download aria-hidden className="size-4" />
                {t("download")}
              </Button>
            )}
          </div>
        )}
      </div>

      {cards.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border bg-card px-5 py-4 text-sm shadow-sm">
          {incomplete.length === 0 ? (
            <CircleCheck aria-hidden className="size-5 shrink-0 text-success" />
          ) : (
            <TriangleAlert aria-hidden className="size-5 shrink-0 text-warning" />
          )}
          <p className="min-w-0 flex-1 basis-48">
            <span className="font-semibold">
              {t("count", { count: cards.length })}
            </span>{" "}
            ·{" "}
            {incomplete.length === 0
              ? t("allComplete")
              : t("incomplete", { count: incomplete.length })}
          </p>
          {incomplete.length > 0 && (
            <Button
              size="sm"
              variant="outline"
              aria-pressed={onlyMissing}
              onClick={() => {
                setOnlyMissing(!onlyMissing);
                toFirstPage();
              }}
            >
              {t(onlyMissing ? "showAll" : "showIncomplete")}
            </Button>
          )}
        </div>
      )}

      {cards.some((card) => card.testPhoto) && (
        <p className="text-sm text-muted-foreground">{t("testPhotos")}</p>
      )}

      {found.length === 0 ? (
        <p className="rounded-2xl border bg-card px-6 py-12 text-center text-sm text-muted-foreground shadow-sm">
          {cards.length === 0 ? t("emptyClass") : tCommon("noResults")}
        </p>
      ) : (
        <>
          <ul className="grid gap-6 lg:grid-cols-2 2xl:grid-cols-3">
            {rows.map((card) => (
              <li key={card.studentId} className="flex min-w-0 flex-col gap-2.5">
                <SchoolCard card={card} />
                {card.missing.length > 0 && (
                  <p className="flex items-start gap-2 text-sm">
                    <TriangleAlert
                      aria-hidden
                      className="mt-0.5 size-4 shrink-0 text-warning"
                    />
                    <span className="min-w-0 flex-1">{missingText(card)}</span>
                    {canComplete && (
                      <Link
                        href={`/students/${card.studentId}`}
                        className="shrink-0 font-semibold text-brand-ink underline-offset-4 hover:underline"
                      >
                        {t("completeCard")}
                      </Link>
                    )}
                  </p>
                )}
              </li>
            ))}
          </ul>
          <Pager {...pager} />
        </>
      )}

      <Dialog open={checking} onOpenChange={setChecking}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t("incomplete", { count: incomplete.length })}
            </DialogTitle>
            <DialogDescription>{t("checkText")}</DialogDescription>
          </DialogHeader>
          <ul className="max-h-[40dvh] divide-y overflow-y-auto rounded-xl border px-4 text-sm">
            {incomplete.map((card) => (
              <li key={card.studentId} className="py-2.5">
                <span className="block font-semibold">
                  {card.lastName} {card.firstName}
                </span>
                <span className="block text-muted-foreground">
                  {missingText(card)}
                </span>
              </li>
            ))}
          </ul>
          <DialogFooter className="sm:flex-wrap">
            {downloadLink(pdf, t("downloadAll", { count: cards.length }), "outline")}
            {complete > 0 &&
              downloadLink(
                `${pdf}?only=complete`,
                t("downloadComplete", { count: complete })
              )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
