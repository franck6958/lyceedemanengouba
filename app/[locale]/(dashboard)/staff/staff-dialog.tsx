"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Select } from "@/components/lesson-book/ui";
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
import { useAttempt } from "@/components/use-attempt";
import { staffSchema, type StaffValues } from "@/lib/validation/staff";
import { createStaff, updateStaff } from "./actions";

/** A new member of staff, or the record of one already there. */
export function StaffDialog({
  trigger,
  member,
}: {
  trigger: ReactNode;
  member?: { id: string; values: StaffValues };
}) {
  const t = useTranslations("staff");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<StaffValues>({
    resolver: zodResolver(staffSchema),
    values: member?.values,
  });

  const onSubmit = (values: StaffValues) => {
    startTransition(async () => {
      const result = member
        ? await attempt(updateStaff(member.id, values))
        : await attempt(createStaff(values));
      if (result === null) return;
      if ("error" in result) {
        toast.error(tCommon("requiredField"));
        return;
      }
      toast.success(t("saved"));
      if (!member) reset();
      setOpen(false);
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t(member ? "editTitle" : "new")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="civility">{t("civility")}</Label>
            <Select id="civility" {...register("civility")}>
              <option value="">{t("noCivility")}</option>
              <option value="M.">M.</option>
              <option value="Mme">Mme</option>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="first_name">{t("firstName")}</Label>
              <Input id="first_name" {...register("first_name")} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="last_name">{t("lastName")}</Label>
              <Input id="last_name" {...register("last_name")} />
            </div>
          </div>
          {(errors.first_name || errors.last_name) && (
            <p className="text-sm text-destructive">{tCommon("requiredField")}</p>
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="position">{t("position")}</Label>
            <Input
              id="position"
              placeholder="Enseignant, Censeur, Secrétaire..."
              {...register("position")}
            />
            {errors.position && (
              <p className="text-sm text-destructive">
                {tCommon("requiredField")}
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="phone">{t("phone")}</Label>
              <Input id="phone" type="tel" {...register("phone")} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="email">{t("email")}</Label>
              <Input id="email" type="email" {...register("email")} />
            </div>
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
