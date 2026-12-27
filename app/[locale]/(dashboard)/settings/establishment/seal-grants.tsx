"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { LoaderCircle, Search, Stamp } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { fold } from "@/lib/fold";
import { setSealGrants } from "./stamp-actions";

export type SealPerson = {
  id: string;
  name: string;
  /** "Enseignant principal", "Enseignant", or their position. */
  duty: string;
  /** Classes they are the main teacher of. */
  classes: string[];
  granted: boolean;
};

/** Who may put the seal on the documents they print. */
export function SealGrants({
  people,
  hasSeal,
}: {
  people: SealPerson[];
  hasSeal: boolean;
}) {
  const t = useTranslations("signatures");
  const [open, setOpen] = useState(false);
  const holders = people.filter((p) => p.granted);
  return (
    <div className="flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h3 className="font-semibold">{t("entrust")}</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {!hasSeal
            ? t("sealFirst")
            : holders.length > 0
              ? t("holders", { count: holders.length })
              : t("noHolders")}
        </p>
      </div>
      <Button
        type="button"
        disabled={!hasSeal && holders.length === 0}
        onClick={() => setOpen(true)}
      >
        <Stamp />
        {t("entrust")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)]">
          <DialogHeader>
            <DialogTitle>{t("entrust")}</DialogTitle>
            <DialogDescription>{t("entrustText")}</DialogDescription>
          </DialogHeader>
          <PeopleForm people={people} onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PeopleForm({
  people,
  onDone,
}: {
  people: SealPerson[];
  onDone: () => void;
}) {
  const t = useTranslations("signatures");
  const tCommon = useTranslations("common");
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState(
    () => new Set(people.filter((p) => p.granted).map((p) => p.id))
  );
  const [isPending, startTransition] = useTransition();
  const words = fold(query).split(/\s+/).filter(Boolean);
  const shown = people.filter((p) => {
    const text = fold([p.name, p.duty, ...p.classes].join(" "));
    return words.every((word) => text.includes(word));
  });
  // Only what was changed here: another administrator may be at it too.
  const changes = people
    .filter((p) => p.granted !== chosen.has(p.id))
    .map((p) => ({ userId: p.id, granted: !p.granted }));

  return (
    <div className="flex min-h-0 flex-col gap-4">
      <div className="relative">
        <Search
          aria-hidden
          className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("searchPeople")}
          aria-label={t("searchPeople")}
          className="ps-9"
        />
      </div>
      <ul className="-mx-2 min-h-0 flex-1 overflow-y-auto">
        {shown.length === 0 && (
          <li className="px-2 py-6 text-center text-sm text-muted-foreground">
            {tCommon("noResults")}
          </li>
        )}
        {shown.map((p) => (
          <li key={p.id}>
            <label className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-muted/60">
              <Checkbox
                checked={chosen.has(p.id)}
                disabled={isPending}
                onCheckedChange={(checked) =>
                  setChosen((before) => {
                    const next = new Set(before);
                    if (checked === true) next.add(p.id);
                    else next.delete(p.id);
                    return next;
                  })
                }
              />
              <span className="min-w-0">
                <span className="block text-sm font-semibold break-words">
                  {p.name}
                </span>
                <span className="block text-sm text-muted-foreground">
                  {[p.duty, p.classes.join(", ")].filter(Boolean).join(" · ")}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">{t("teacherRule")}</p>
      <DialogFooter>
        <Button type="button" variant="outline" disabled={isPending} onClick={onDone}>
          {tCommon("cancel")}
        </Button>
        <Button
          type="button"
          disabled={isPending || changes.length === 0}
          onClick={() =>
            startTransition(async () => {
              try {
                const result = await setSealGrants(changes);
                if ("error" in result) throw new Error(result.error);
                toast.success(t("grantsSaved"));
                onDone();
              } catch {
                toast.error(t("error"));
              }
            })
          }
        >
          {isPending && <LoaderCircle className="animate-spin" />}
          {t("save")}
        </Button>
      </DialogFooter>
    </div>
  );
}
