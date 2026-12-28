"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { KeyRound, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { giveNewCode } from "@/lib/access-code-actions";
import type { AccessKind } from "@/lib/access-code-format";

/** Asks first: the code already handed out stops working. */
export function NewCodeButton({
  studentId,
  name,
  kind,
  label,
}: {
  studentId: string;
  name: string;
  kind: AccessKind;
  label: string;
}) {
  const t = useTranslations("accessCodes");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [given, setGiven] = useState<{ matricule: string; code: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const give = () =>
    startTransition(async () => {
      // Without network, the page stays and the user can try again.
      const result = await giveNewCode(studentId, kind).catch(() => ({
        error: "network" as const,
      }));
      if ("error" in result) toast.error(t("error"));
      else setGiven(result);
    });

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        aria-label={`${label} · ${name}`}
        onClick={() => {
          setGiven(null);
          setOpen(true);
        }}
      >
        <KeyRound aria-hidden />
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t(kind === "pupil" ? "newPupilCode" : "newParentCode")}
            </DialogTitle>
            <DialogDescription>
              {given
                ? t("givenText")
                : t(kind === "pupil" ? "askPupil" : "askParent", { name })}
            </DialogDescription>
          </DialogHeader>
          {given ? (
            <>
              <dl className="grid gap-3 rounded-2xl bg-brand-soft p-5 text-center text-brand-ink">
                <div>
                  <dt className="text-xs">{t("matricule")}</dt>
                  <dd className="font-semibold">{given.matricule}</dd>
                </div>
                <div>
                  <dt className="text-xs">{t("code")}</dt>
                  <dd
                    role="status"
                    dir="ltr"
                    className="font-mono text-3xl font-bold tracking-wider"
                  >
                    {given.code}
                  </dd>
                </div>
              </dl>
              <DialogFooter>
                <Button onClick={() => setOpen(false)}>{t("close")}</Button>
              </DialogFooter>
            </>
          ) : (
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                {tCommon("cancel")}
              </Button>
              <Button disabled={isPending} onClick={give}>
                {isPending && <LoaderCircle aria-hidden className="animate-spin" />}
                {t("give")}
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
