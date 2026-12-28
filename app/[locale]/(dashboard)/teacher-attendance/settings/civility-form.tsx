"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { WandSparkles } from "lucide-react";
import { useRun } from "@/components/teacher-attendance/use-run";
import { Button } from "@/components/ui/button";
import type { Suggestion } from "@/lib/civility-suggestion";
import type { CivilityValues } from "@/lib/validation/staff";
import { saveCivilities } from "../actions";

type Civility = CivilityValues[number]["civility"];

/** M. or Mme for each teacher, in one go. Those left blank wait for later. */
export function CivilityForm({
  people,
}: {
  people: { id: string; name: string; suggested: Suggestion | null }[];
}) {
  const t = useTranslations("teacherAttendance.settings");
  const [isPending, run] = useRun();
  const [chosen, setChosen] = useState<Record<string, Civility | undefined>>({});
  // Someone else may have filled in a record since: it has left the list.
  const values = people.flatMap(({ id }) => {
    const civility = chosen[id];
    return civility ? [{ id, civility }] : [];
  });
  // What has been chosen by hand is left alone.
  const open = people.filter((p) => p.suggested && !chosen[p.id]);
  const [proposed, setProposed] = useState(false);
  /** Proposed without being sure, and not looked at yet. */
  const [doubtful, setDoubtful] = useState<ReadonlySet<string>>(new Set());
  const propose = () => {
    setChosen((before) => ({
      ...before,
      ...Object.fromEntries(open.map((p) => [p.id, p.suggested!.civility])),
    }));
    setDoubtful((before) =>
      new Set([...before, ...open.filter((p) => !p.suggested!.sure).map((p) => p.id)])
    );
    setProposed(true);
  };
  return (
    // On a phone, the room under the icon goes to the names.
    <div className="-ms-7.5 mt-2 sm:ms-0">
      <p className="mb-3 text-sm text-muted-foreground">{t("civilityHint")}</p>
      <div className="mb-3 flex flex-col items-start gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-11"
          disabled={isPending || open.length === 0}
          onClick={propose}
        >
          <WandSparkles aria-hidden className="size-4" />
          {t("civilityPropose")}
        </Button>
        <p aria-live="polite" className="text-sm font-medium">
          {proposed && t("civilityProposed")}
        </p>
      </div>
      <ul className="max-h-96 divide-y overflow-y-auto rounded-lg border px-2 sm:px-3">
        {people.map(({ id, name }) => (
          <li key={id} className="flex items-center justify-between gap-3 py-1.5">
            <span className="min-w-0 break-words">
              <span id={`civility-${id}`}>{name}</span>
              {doubtful.has(id) && (
                <span className="block text-sm font-semibold text-[#8a5a00] dark:text-[#f4b740]">
                  {t("civilityCheck")}
                </span>
              )}
            </span>
            <div
              role="group"
              aria-labelledby={`civility-${id}`}
              className="flex shrink-0 gap-1.5 sm:gap-2"
            >
              {(["M.", "Mme"] as const).map((c) => (
                <Button
                  key={c}
                  type="button"
                  variant={chosen[id] === c ? "default" : "outline"}
                  aria-pressed={chosen[id] === c}
                  disabled={isPending}
                  className="h-11 w-12 px-0 sm:w-14"
                  // Pressed again, it is taken back.
                  onClick={() => {
                    setChosen((before) => ({
                      ...before,
                      [id]: before[id] === c ? undefined : c,
                    }));
                    setDoubtful((before) => new Set([...before].filter((d) => d !== id)));
                  }}
                >
                  <bdi>{c}</bdi>
                </Button>
              ))}
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button
          type="button"
          disabled={isPending || values.length === 0}
          onClick={() =>
            run(() => saveCivilities(values), t("civilitySaved"), () => {
              setChosen({});
              setProposed(false);
              setDoubtful(new Set());
            })
          }
        >
          {t("save")}
        </Button>
        <span aria-live="polite" className="text-sm text-muted-foreground">
          {t("civilityCount", { count: values.length, total: people.length })}
        </span>
      </div>
    </div>
  );
}
