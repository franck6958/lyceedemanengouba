"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Mail, Phone, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { chipTone } from "@/lib/chip-tone";
import { cn } from "@/lib/utils";
import { guardianSchema, type GuardianValues } from "@/lib/validation/students";
import { addGuardian } from "../actions";
import { Panel, PanelEmpty } from "./panel";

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
  canManage,
}: {
  studentId: string;
  guardians: GuardianItem[];
  canManage: boolean;
}) {
  const t = useTranslations("studentRecord");

  return (
    <Panel
      title={t("guardians")}
      action={canManage && <AddGuardian studentId={studentId} />}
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
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <p className="font-semibold wrap-break-word">
                    {g.lastName} {g.firstName}
                  </p>
                  {g.isPrimary && (
                    <Badge className="px-3 py-1">{t("primaryContact")}</Badge>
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
                        {g.phone}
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
  const t = useTranslations("students");
  const tRecord = useTranslations("studentRecord");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<GuardianValues>({
    resolver: zodResolver(guardianSchema),
    defaultValues: { student_id: studentId },
  });

  const onSubmit = (values: GuardianValues) =>
    startTransition(async () => {
      const result = await addGuardian(values);
      if (result?.error) {
        toast.error(t("actionError"));
        return;
      }
      toast.success(tRecord("guardianAdded"));
      reset({ student_id: studentId });
      setOpen(false);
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
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Plus className="size-4" />
          {tCommon("add")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tRecord("addGuardian")}</DialogTitle>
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
