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
import type { SchoolYear } from "@/lib/generated/prisma/client";
import { formatDate } from "@/lib/format";
import {
  schoolYearSchema,
  type SchoolYearValues,
} from "@/lib/validation/settings";
import { createSchoolYear, setCurrentSchoolYear } from "./actions";

export function SchoolYears({ schoolYears }: { schoolYears: SchoolYear[] }) {
  const t = useTranslations("settings.schoolYears");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SchoolYearValues>({ resolver: zodResolver(schoolYearSchema) });

  const onSubmit = (values: SchoolYearValues) => {
    startTransition(async () => {
      const result = await createSchoolYear(values);
      if (result?.error) {
        toast.error(tCommon("requiredField"));
      } else {
        toast.success(tCommon("save"));
        reset();
        setOpen(false);
      }
    });
  };

  const handleSetCurrent = (id: string) => {
    startTransition(async () => {
      const result = await setCurrentSchoolYear(id);
      if (result?.error) toast.error(result.error);
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{t("title")}</h3>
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
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="label">{t("label")}</Label>
                <Input
                  id="label"
                  placeholder="2026-2027"
                  {...register("label")}
                />
                {errors.label && (
                  <p className="text-sm text-destructive">
                    {tCommon("requiredField")}
                  </p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="start_date">{t("startDate")}</Label>
                  <Input
                    id="start_date"
                    type="date"
                    {...register("start_date")}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="end_date">{t("endDate")}</Label>
                  <Input id="end_date" type="date" {...register("end_date")} />
                  {errors.end_date && (
                    <p className="text-sm text-destructive">
                      {errors.end_date.message}
                    </p>
                  )}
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
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("label")}</TableHead>
            <TableHead>{t("startDate")}</TableHead>
            <TableHead>{t("endDate")}</TableHead>
            <TableHead className="text-right">{tCommon("actions")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {schoolYears.length === 0 && (
            <TableRow>
              <TableCell colSpan={4} className="text-center text-muted-foreground">
                {tCommon("noResults")}
              </TableCell>
            </TableRow>
          )}
          {schoolYears.map((year) => (
            <TableRow key={year.id}>
              <TableCell className="font-medium">
                {year.label}
                {year.isCurrent && (
                  <Badge variant="secondary" className="ml-2">
                    {t("current")}
                  </Badge>
                )}
              </TableCell>
              <TableCell>{formatDate(year.startDate)}</TableCell>
              <TableCell>{formatDate(year.endDate)}</TableCell>
              <TableCell className="text-right">
                {!year.isCurrent && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={isPending}
                    onClick={() => handleSetCurrent(year.id)}
                  >
                    {t("current")}
                  </Button>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
