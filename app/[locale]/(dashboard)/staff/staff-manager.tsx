"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Plus, Users } from "lucide-react";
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
import {
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import type { Staff } from "@/lib/generated/prisma/client";
import { staffSchema, type StaffValues } from "@/lib/validation/staff";
import { createStaff } from "./actions";

export function StaffManager({
  staff,
  canManage,
}: {
  staff: Staff[];
  canManage: boolean;
}) {
  const t = useTranslations("staff");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<StaffValues>({ resolver: zodResolver(staffSchema) });

  const onSubmit = (values: StaffValues) => {
    startTransition(async () => {
      const result = await createStaff(values);
      if (result?.error) {
        toast.error(tCommon("requiredField"));
      } else {
        toast.success(tCommon("save"));
        reset();
        setOpen(false);
      }
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{t("title")}</h3>
        {canManage && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline">
                <Plus className="size-4" />
                {t("new")}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("new")}</DialogTitle>
              </DialogHeader>
              <form
                onSubmit={handleSubmit(onSubmit)}
                className="flex flex-col gap-4"
              >
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="first_name">Prénom</Label>
                    <Input id="first_name" {...register("first_name")} />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="last_name">Nom</Label>
                    <Input id="last_name" {...register("last_name")} />
                  </div>
                </div>
                {(errors.first_name || errors.last_name) && (
                  <p className="text-sm text-destructive">
                    {tCommon("requiredField")}
                  </p>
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
                    <Input id="phone" {...register("phone")} />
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
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {tCommon("results", { count: staff.length })}
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("title")}</TableHead>
            <TableHead>{t("position")}</TableHead>
            <TableHead>{t("phone")}</TableHead>
            <TableHead>{t("email")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {staff.length === 0 && (
            <TableEmpty colSpan={4} icon={<Users />}>
              {tCommon("noResults")}
            </TableEmpty>
          )}
          {staff.map((member) => (
            <TableRow key={member.id}>
              <TableCell className="font-medium">
                <Link href={`/staff/${member.id}`} className="hover:underline">
                  {member.lastName} {member.firstName}
                </Link>
              </TableCell>
              <TableCell>{member.position}</TableCell>
              <TableCell>{member.phone}</TableCell>
              <TableCell>{member.email}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
