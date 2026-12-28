"use client";

import { useEffect, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAttempt } from "@/components/use-attempt";
import {
  SEARCH_MAX_LENGTH,
  SEARCH_MIN_LENGTH,
  type SearchHit,
} from "@/lib/search";
import type { UserRole } from "@/lib/generated/prisma/client";
import { RELATIONSHIPS } from "@/lib/validation/account-request";
import {
  NEW_STAFF as NEW_RECORD,
  type NewLinkedRecordValues,
} from "@/lib/validation/users";
import { createLinkedRecord, relinkUserAccount } from "./actions";

const DEBOUNCE_MS = 250;

type Child = { id: string; name: string; matricule: string };

/** Links an account to an existing record or, for parents and staff, to a new
 *  one. Pupils are only created by enrolling them. */
export function RelinkDialog({
  userId,
  role,
  options,
  onClose,
  errorMessage,
}: {
  userId: string;
  role: UserRole;
  options: { id: string; label: string }[];
  onClose: () => void;
  errorMessage: (code: string) => string;
}) {
  const t = useTranslations("settings.users");
  const tSignup = useTranslations("auth.signup");
  const tCommon = useTranslations("common");
  const isParent = role === "parent";
  const canCreate = role !== "eleve";
  const [linkId, setLinkId] = useState(
    canCreate && options.length === 0 ? NEW_RECORD : ""
  );
  const [lastName, setLastName] = useState("");
  const [firstName, setFirstName] = useState("");
  const [relationship, setRelationship] = useState<
    NewLinkedRecordValues["relationship"]
  >();
  const [children, setChildren] = useState<Child[]>([]);
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();

  const creating = linkId === NEW_RECORD;
  const complete = creating
    ? !!lastName.trim() &&
      !!firstName.trim() &&
      (!isParent || (!!relationship && children.length > 0))
    : !!linkId;

  const submit = () => {
    if (!complete) return;
    startTransition(async () => {
      const result = creating
        ? await attempt(createLinkedRecord(userId, {
            last_name: lastName,
            first_name: firstName,
            relationship,
            student_ids: children.map((c) => c.id),
          }))
        : await attempt(relinkUserAccount(userId, linkId));
      if (result === null) return;
      if ("error" in result && result.error) {
        toast.error(errorMessage(result.error));
      } else {
        toast.success(tCommon("save"));
        onClose();
      }
    });
  };

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
      >
        <DialogHeader>
          <DialogTitle>{t("relinkTitle")}</DialogTitle>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="relink-target">{t("linkTarget")}</Label>
            <Select
              value={linkId}
              onValueChange={setLinkId}
              disabled={!canCreate && options.length === 0}
            >
              <SelectTrigger id="relink-target" className="w-full">
                <SelectValue placeholder="—" />
              </SelectTrigger>
              <SelectContent>
                {canCreate && (
                  <SelectItem value={NEW_RECORD}>{t("newStaff")}</SelectItem>
                )}
                {options.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!canCreate && options.length === 0 && (
              <p className="text-xs text-muted-foreground">
                {t("noStudentTargets")}
              </p>
            )}
          </div>
          {creating && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="relink-last-name">{t("staffLastName")}</Label>
                <Input
                  id="relink-last-name"
                  maxLength={100}
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="relink-first-name">{t("staffFirstName")}</Label>
                <Input
                  id="relink-first-name"
                  maxLength={100}
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                />
              </div>
            </div>
          )}
          {creating && isParent && (
            <>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="relink-relationship">
                  {t("relationship")}
                </Label>
                <Select
                  value={relationship ?? ""}
                  onValueChange={(value) =>
                    setRelationship(value as typeof relationship)
                  }
                >
                  <SelectTrigger id="relink-relationship" className="w-full">
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent>
                    {RELATIONSHIPS.map((r) => (
                      <SelectItem key={r} value={r}>
                        {tSignup(`relationships.${r}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <ChildrenPicker value={children} onChange={setChildren} />
            </>
          )}
          <DialogFooter>
            <Button type="submit" disabled={isPending || !complete}>
              {tCommon("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ChildrenPicker({
  value,
  onChange,
}: {
  value: Child[];
  onChange: (children: Child[]) => void;
}) {
  const t = useTranslations("settings.users");
  const tCommon = useTranslations("common");
  const tSearch = useTranslations("search");
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<{
    query: string;
    hits: SearchHit[];
    failed: boolean;
  } | null>(null);

  const trimmed = query.trim();
  const searching = trimmed.length >= SEARCH_MIN_LENGTH;
  // Answers to an earlier query are never shown under the current one.
  const current = searching && result?.query === trimmed ? result : null;
  const hits = (current?.hits ?? []).filter(
    (hit) => hit.kind === "student" && !value.some((c) => c.id === hit.id)
  );

  useEffect(() => {
    if (!searching) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        if (!response.ok) throw new Error(String(response.status));
        setResult({ query: trimmed, hits: await response.json(), failed: false });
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
  }, [trimmed, searching]);

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="relink-children">{t("children")}</Label>
      {value.length > 0 && (
        <ul className="flex flex-col gap-1">
          {value.map((child) => (
            <li
              key={child.id}
              className="flex items-center gap-2 rounded-xl bg-accent px-3 py-1 text-sm text-accent-foreground"
            >
              <span className="min-w-0 flex-1 truncate">
                {child.name} ({child.matricule})
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`${tCommon("delete")} ${child.name}`}
                onClick={() => onChange(value.filter((c) => c.id !== child.id))}
              >
                <X className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Input
        id="relink-children"
        type="search"
        autoComplete="off"
        maxLength={SEARCH_MAX_LENGTH}
        placeholder={t("childrenSearch")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        // Enter while searching must not submit the form.
        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
      />
      {hits.length > 0 && (
        <ul className="max-h-48 overflow-y-auto rounded-xl border p-1">
          {hits.map((hit) => (
            <li key={hit.id}>
              <button
                type="button"
                className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 py-1.5 text-start text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                onClick={() => {
                  onChange([
                    ...value,
                    { id: hit.id, name: hit.title, matricule: hit.detail },
                  ]);
                  setQuery("");
                }}
              >
                <Plus aria-hidden className="size-4 shrink-0" />
                <span className="min-w-0 truncate">{hit.title}</span>
                <span className="ms-auto shrink-0 text-xs text-muted-foreground">
                  {hit.detail}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p role="status" className="text-xs text-muted-foreground">
        {current && hits.length === 0
          ? tSearch(current.failed ? "error" : "empty")
          : t("childrenHint")}
      </p>
    </div>
  );
}
