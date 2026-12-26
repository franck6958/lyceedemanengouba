"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Mail, Pencil, Phone, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { chipTone } from "@/lib/chip-tone";
import { cn } from "@/lib/utils";
import { guardianSchema, type GuardianValues } from "@/lib/validation/students";
import { addGuardian } from "../actions";
import { Panel, PanelEmpty } from "./panel";
import { updateGuardian } from "./record-actions";

export type GuardianItem = {
  id: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string | null;
  relationship: string;
  isPrimary: boolean;
};

const contact =
  "inline-flex min-h-9 max-w-full items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors hover:bg-brand-soft";

export function GuardiansManager({
  studentId,
  guardians,
  canAdd,
  canEdit,
}: {
  studentId: string;
  guardians: GuardianItem[];
  canAdd: boolean;
  canEdit: boolean;
}) {
  const t = useTranslations("studentRecord");

  return (
    <Panel
      title={t("guardians")}
      action={canAdd && <AddGuardian studentId={studentId} />}
    >
      {guardians.length === 0 ? (
        <PanelEmpty>{t("noGuardians")}</PanelEmpty>
      ) : (
        <ul className="flex flex-col divide-y">
          {guardians.map((g, i) => (
            <li key={g.id} className="flex gap-4 py-4 first:pt-0 last:pb-0">
              <span
                aria-hidden
                className={cn(
                  "grid size-11 shrink-0 place-items-center rounded-full text-sm font-bold",
                  chipTone(i)
                )}
              >
                {`${g.lastName.charAt(0)}${g.firstName.charAt(0)}`.toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                    <p className="font-semibold wrap-break-word">
                      {g.lastName} {g.firstName}
                    </p>
                    {g.isPrimary && (
                      <Badge className="px-3 py-1">{t("primaryContact")}</Badge>
                    )}
                  </div>
                  {canEdit && (
                    <EditGuardian studentId={studentId} guardian={g} />
                  )}
                </div>
                <p className="text-sm wrap-break-word text-muted-foreground">
                  {g.relationship}
                </p>
                {g.phone || g.email ? (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {g.phone && (
                      <a
                        href={`tel:${g.phone.replace(/[^\d+]/g, "")}`}
                        className={contact}
                      >
                        <Phone aria-hidden className="size-4 shrink-0" />
                        <bdi dir="ltr">{g.phone}</bdi>
                      </a>
                    )}
                    {g.email && (
                      <a href={`mailto:${g.email}`} className={contact}>
                        <Mail aria-hidden className="size-4 shrink-0" />
                        <span className="truncate">{g.email}</span>
                      </a>
                    )}
                  </div>
                ) : (
                  <p className="mt-1 text-sm text-muted-foreground">
                    {t("noContact")}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function AddGuardian({ studentId }: { studentId: string }) {
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Plus className="size-4" />
        {tCommon("add")}
      </Button>
      {open && (
        <GuardianDialog studentId={studentId} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

function EditGuardian({
  studentId,
  guardian,
}: {
  studentId: string;
  guardian: GuardianItem;
}) {
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        className="shrink-0"
        aria-label={`${tCommon("edit")} : ${guardian.lastName} ${guardian.firstName}`}
        onClick={() => setOpen(true)}
      >
        <Pencil className="size-4" />
        <span className="max-sm:hidden">{tCommon("edit")}</span>
      </Button>
      {open && (
        <GuardianDialog
          studentId={studentId}
          guardian={guardian}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

/** Adds a parent or, given one, changes their details. */
function GuardianDialog({
  studentId,
  guardian,
  onClose,
}: {
  studentId: string;
  guardian?: GuardianItem;
  onClose: () => void;
}) {
  const t = useTranslations("students");
  const tRecord = useTranslations("studentRecord");
  const tCommon = useTranslations("common");
  const [isPending, startTransition] = useTransition();
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<GuardianValues>({
    resolver: zodResolver(guardianSchema),
    defaultValues: {
      student_id: studentId,
      last_name: guardian?.lastName ?? "",
      first_name: guardian?.firstName ?? "",
      relationship: guardian?.relationship ?? "",
      phone: guardian?.phone ?? "",
      email: guardian?.email ?? "",
    },
  });

  const onSubmit = (values: GuardianValues) =>
    startTransition(async () => {
      const result = await (
        guardian
          ? updateGuardian({ ...values, guardian_id: guardian.id })
          : addGuardian(values)
      ).catch(() => ({ error: "failed" }));
      if ("error" in result && result.error) {
        toast.error(t("actionError"));
        return;
      }
      toast.success(tRecord(guardian ? "guardianUpdated" : "guardianAdded"));
      onClose();
    });

  const field = (
    name: "last_name" | "first_name" | "relationship" | "phone" | "email",
    label: string,
    props?: React.ComponentProps<"input">
  ) => (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={`guardian-${name}`}>{label}</Label>
      <Input
        id={`guardian-${name}`}
        aria-invalid={!!errors[name]}
        {...props}
        {...register(name)}
      />
      {errors[name] && (
        <p className="text-sm text-destructive">
          {name === "email" ? tRecord("invalidEmail") : tCommon("requiredField")}
        </p>
      )}
    </div>
  );

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {tRecord(guardian ? "editGuardian" : "addGuardian")}
          </DialogTitle>
        </DialogHeader>
        <form
          noValidate
          onSubmit={handleSubmit(onSubmit)}
          className="flex flex-col gap-4"
        >
          <div className="grid grid-cols-2 gap-4">
            {field("last_name", t("lastName"))}
            {field("first_name", t("firstName"))}
          </div>
          {field("relationship", t("guardianRelationship"), {
            placeholder: tRecord("relationshipPlaceholder"),
          })}
          <div className="grid gap-4 sm:grid-cols-2">
            {field("phone", t("guardianPhone"), { type: "tel" })}
            {field("email", t("guardianEmail"), { type: "email" })}
          </div>
          {guardian && !guardian.isPrimary && (
            <Label className="flex items-center gap-2.5">
              <Checkbox
                onCheckedChange={(checked) =>
                  setValue("is_primary", checked === true)
                }
              />
              {tRecord("makePrimary")}
            </Label>
          )}
          <DialogFooter>
            <Button type="submit" disabled={isPending}>
              {tCommon("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
