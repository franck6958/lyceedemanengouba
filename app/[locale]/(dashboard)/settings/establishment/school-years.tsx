"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CalendarDays, Pencil, Plus } from "lucide-react";
import { RowTile } from "@/components/row-tile";
import { Badge } from "@/components/ui/badge";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAttempt } from "@/components/use-attempt";
import type { SchoolYear } from "@/lib/generated/prisma/client";
import { formatDate } from "@/lib/format";
import {
  schoolYearSchema,
  type SchoolYearValues,
} from "@/lib/validation/settings";
import { saveSchoolYear, setCurrentSchoolYear } from "./actions";

export function SchoolYears({ schoolYears }: { schoolYears: SchoolYear[] }) {
  const t = useTranslations("settings.schoolYears");
  const tCommon = useTranslations("common");
  const [editing, setEditing] = useState<SchoolYear | null>(null);
  const [open, setOpen] = useState(false);
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SchoolYearValues>({ resolver: zodResolver(schoolYearSchema) });

  const openForm = (year: SchoolYear | null) => {
    setEditing(year);
    reset({
      label: year?.label ?? "",
      start_date: year ? formatDate(year.startDate) : "",
      end_date: year ? formatDate(year.endDate) : "",
    });
    setOpen(true);
  };

  const onSubmit = (values: SchoolYearValues) => {
    startTransition(async () => {
      const result = await attempt(saveSchoolYear(editing?.id ?? null, values));
      if (result === null) return;
      if ("error" in result) {
        toast.error(t("error"));
      } else {
        toast.success(t("saved"));
        setOpen(false);
      }
    });
  };

  const handleSetCurrent = (id: string) => {
    startTransition(async () => {
      const result = await attempt(setCurrentSchoolYear(id));
      if (result === null) return;
      if (result && "error" in result) toast.error(t("error"));
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{t("title")}</h3>
        <Button size="sm" variant="outline" onClick={() => openForm(null)}>
          <Plus className="size-4" />
          {t("new")}
        </Button>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t(editing ? "edit" : "new")}</DialogTitle>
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
                  {errors.start_date && (
                    <p className="text-sm text-destructive">
                      {tCommon("requiredField")}
                    </p>
                  )}
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="end_date">{t("endDate")}</Label>
                  <Input id="end_date" type="date" {...register("end_date")} />
                  {errors.end_date && (
                    <p className="text-sm text-destructive">
                      {errors.end_date.type === "custom"
                        ? t("endBeforeStart")
                        : tCommon("requiredField")}
                    </p>
                  )}
                </div>
              </div>
              {editing && (
                <p className="text-xs text-muted-foreground">
                  {t("datesHint")}
                </p>
              )}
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
            <TableHead className="text-end">{tCommon("actions")}</TableHead>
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
                <span className="flex items-center gap-3 font-semibold">
                  <RowTile tone={year.isCurrent ? "violet" : "slate"}>
                    <CalendarDays />
                  </RowTile>
                  {year.label}
                  {year.isCurrent && <Badge>{t("current")}</Badge>}
                </span>
              </TableCell>
              <TableCell>{formatDate(year.startDate)}</TableCell>
              <TableCell>{formatDate(year.endDate)}</TableCell>
              <TableCell className="text-end">
                {!year.isCurrent && (
                  <Button
                    size="sm"
                    variant="row"
                    className="me-1.5"
                    disabled={isPending}
                    onClick={() => handleSetCurrent(year.id)}
                  >
                    {t("current")}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="row"
                  disabled={isPending}
                  aria-label={`${tCommon("edit")} : ${year.label}`}
                  onClick={() => openForm(year)}
                >
                  <Pencil className="size-4" />
                  {tCommon("edit")}
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
