"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { LoaderCircle, Printer } from "lucide-react";
import { NewCodeButton } from "@/components/new-code-button";
import { Pager, SearchField, usePaged } from "@/components/pager";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useRouter } from "@/i18n/navigation";
import type { AccessKind } from "@/lib/access-code-format";
import type { CodeRow } from "@/lib/access-codes";
import { fold } from "@/lib/fold";
import { cn } from "@/lib/utils";
import { ClassOptions } from "../students/student-dialog";
import type { ClassOption } from "../students/students-browser";

const KINDS: AccessKind[] = ["pupil", "parent"];

const LOOK: Record<CodeRow["pupil"], string> = {
  open: "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200",
  given: "bg-orange-100 text-orange-800 dark:bg-orange-400/15 dark:text-orange-200",
  none: "bg-slate-200 text-slate-800 dark:bg-slate-400/20 dark:text-slate-200",
};

/** Coupons to print for a class, and who has opened their account. */
export function CodesBrowser({
  classes,
  classId,
  level,
  levelClasses,
  rows: pupils,
}: {
  classes: ClassOption[];
  classId: string;
  level: string;
  /** Classes of that level the user may print. */
  levelClasses: number;
  rows: CodeRow[];
}) {
  const t = useTranslations("accessCodes");
  const tCode = useTranslations("auth.code");
  const tStudents = useTranslations("students");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [query, setQuery] = useState("");

  const words = fold(query).split(/\s+/).filter(Boolean);
  const found = pupils.filter((p) => {
    const text = fold(`${p.name} ${p.matricule}`);
    return words.every((word) => text.includes(word));
  });
  const { rows, toFirstPage, pager } = usePaged(found);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <Select
          value={classId}
          onValueChange={(id) =>
            startTransition(() => router.push(`/access-codes?class=${id}`))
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
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {KINDS.map((kind) => {
          const left = pupils.filter((p) => p[kind] !== "open").length;
          return (
            <section
              key={kind}
              className="flex flex-col gap-4 rounded-2xl border bg-card p-5 shadow-sm"
            >
              <div className="flex-1">
                <h2 className="font-bold">{t(`${kind}.title`)}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t(`${kind}.text`)}
                </p>
                <p className="mt-2 text-sm font-semibold tabular-nums">
                  {t("opened", {
                    count: pupils.length - left,
                    total: pupils.length,
                  })}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {left > 0 && (
                  <Button asChild>
                    {/* Download endpoint (route handler), not a page. */}
                    <a href={`/access-codes/pdf?kind=${kind}&class=${classId}`} download>
                      <Printer aria-hidden />
                      {t("printClass", { count: left })}
                    </a>
                  </Button>
                )}
                {levelClasses > 1 && (
                  <Button asChild variant="outline">
                    <a
                      href={`/access-codes/pdf?kind=${kind}&level=${encodeURIComponent(level)}`}
                      download
                    >
                      <Printer aria-hidden />
                      {t("printLevel", { level })}
                    </a>
                  </Button>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {found.length === 0 ? (
        <p className="rounded-2xl border bg-card px-6 py-12 text-center text-sm text-muted-foreground shadow-sm">
          {pupils.length === 0 ? t("emptyClass") : tCommon("noResults")}
        </p>
      ) : (
        <>
          <ul className="divide-y rounded-2xl border bg-card shadow-sm">
            {rows.map((p) => (
              <li
                key={p.studentId}
                className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-semibold wrap-anywhere">{p.name}</p>
                  <p className="text-sm text-muted-foreground">{p.matricule}</p>
                </div>
                {KINDS.map((kind) => (
                  <div
                    key={kind}
                    className="flex flex-wrap items-center justify-between gap-2 lg:w-80"
                  >
                    <span className="flex flex-col items-start gap-1">
                      <span className="text-xs text-muted-foreground">
                        {tCode(kind)}
                      </span>
                      <Badge className={cn("py-1", LOOK[p[kind]])}>
                        {t(`${kind}.${p[kind]}`)}
                      </Badge>
                    </span>
                    <NewCodeButton
                      studentId={p.studentId}
                      name={p.name}
                      kind={kind}
                      label={t("newCode")}
                    />
                  </div>
                ))}
              </li>
            ))}
          </ul>
          <Pager {...pager} />
        </>
      )}
    </div>
  );
}
