"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Plus } from "lucide-react";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  Guardian,
  StudentGuardian,
} from "@/lib/generated/prisma/client";
import { guardianSchema, type GuardianValues } from "@/lib/validation/students";
import { addGuardian } from "../actions";

type StudentGuardianRow = StudentGuardian & {
  guardian: Guardian;
  };

export function GuardiansManager({
  studentId,
  guardians,
  canManage,
}: {
  studentId: string;
  guardians: StudentGuardianRow[];
  canManage: boolean;
}) {
  const t = useTranslations("students");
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

  const onSubmit = (values: GuardianValues) => {
    startTransition(async () => {
      const result = await addGuardian(values);
      if (result?.error) {
        toast.error(tCommon("requiredField"));
      } else {
        toast.success(tCommon("save"));
        reset({ student_id: studentId });
        setOpen(false);
      }
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{t("guardians")}</h3>
        {canManage && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline">
                <Plus className="size-4" />
                {tCommon("add")}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("guardians")}</DialogTitle>
              </DialogHeader>
              <form
                onSubmit={handleSubmit(onSubmit)}
                className="flex flex-col gap-4"
              >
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
                  <p className="text-sm text-destructive">
                    {tCommon("requiredField")}
                  </p>
                )}
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="relationship">
                    {t("guardianRelationship")}
                  </Label>
                  <Input
                    id="relationship"
                    placeholder="Père, Mère, Tuteur..."
                    {...register("relationship")}
                  />
                  {errors.relationship && (
                    <p className="text-sm text-destructive">
                      {tCommon("requiredField")}
                    </p>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="phone">{t("guardianPhone")}</Label>
                    <Input id="phone" {...register("phone")} />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="email">{t("guardianEmail")}</Label>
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
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("guardianName")}</TableHead>
            <TableHead>{t("guardianRelationship")}</TableHead>
            <TableHead>{t("guardianPhone")}</TableHead>
            <TableHead>{t("guardianEmail")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {guardians.length === 0 && (
            <TableRow>
              <TableCell colSpan={4} className="text-center text-muted-foreground">
                {tCommon("noResults")}
              </TableCell>
            </TableRow>
          )}
          {guardians.map((g) => (
            <TableRow key={g.guardianId}>
              <TableCell className="font-medium">
                {g.guardian.lastName} {g.guardian.firstName}
                {g.isPrimary && (
                  <Badge variant="secondary" className="ml-2">
                    {g.relationship}
                  </Badge>
                )}
              </TableCell>
              <TableCell>{g.relationship}</TableCell>
              <TableCell>{g.guardian.phone}</TableCell>
              <TableCell>{g.guardian.email}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
