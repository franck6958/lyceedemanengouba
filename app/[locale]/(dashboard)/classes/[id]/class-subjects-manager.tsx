"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { BookOpen, Plus, Trash2 } from "lucide-react";
import { RowTile } from "@/components/row-tile";
import { Badge } from "@/components/ui/badge";
import { Pager, usePaged } from "@/components/pager";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAttempt } from "@/components/use-attempt";
import type { Subject } from "@/lib/generated/prisma/client";
import {
  classSubjectSchema,
  type ClassSubjectValues,
} from "@/lib/validation/classes";
import { addClassSubject, removeClassSubject } from "../actions";

type ClassSubjectRow = {
  subjectId: string;
  nameFr: string;
  coefficient: number;
};

export function ClassSubjectsManager({
  classId,
  assigned,
  availableSubjects,
  canManage,
}: {
  classId: string;
  assigned: ClassSubjectRow[];
  availableSubjects: Subject[];
  canManage: boolean;
}) {
  const t = useTranslations("classes");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const { rows, pager } = usePaged(assigned);
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<ClassSubjectValues>({
    resolver: zodResolver(classSubjectSchema),
    defaultValues: { class_id: classId, coefficient: 1 },
  });

  const onSubmit = (values: ClassSubjectValues) => {
    startTransition(async () => {
      const result = await attempt(addClassSubject(values));
      if (result === null) return;
      if (result?.error) {
        toast.error(tCommon("requiredField"));
      } else {
        toast.success(tCommon("save"));
        reset({ class_id: classId, coefficient: 1 });
        setOpen(false);
      }
    });
  };

  const handleRemove = (subjectId: string) => {
    startTransition(async () => {
      const result = await attempt(removeClassSubject(classId, subjectId));
      if (result === null) return;
      if (result && "error" in result) toast.error(t("error"));
    });
  };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{t("subjectsInClass")}</h3>
        {canManage && availableSubjects.length > 0 && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline">
                <Plus className="size-4" />
                {tCommon("add")}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("subjectsInClass")}</DialogTitle>
              </DialogHeader>
              <form
                onSubmit={handleSubmit(onSubmit)}
                className="flex flex-col gap-4"
              >
                <div className="flex flex-col gap-1.5">
                  <Label>{t("name")}</Label>
                  <Select
                    onValueChange={(value) => setValue("subject_id", value)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="—" />
                    </SelectTrigger>
                    <SelectContent>
                      {availableSubjects.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.nameFr}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.subject_id && (
                    <p className="text-sm text-destructive">
                      {tCommon("requiredField")}
                    </p>
                  )}
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="coefficient">{t("coefficient")}</Label>
                  <Input
                    id="coefficient"
                    type="number"
                    step="0.5"
                    min={0.5}
                    {...register("coefficient", { valueAsNumber: true })}
                  />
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
            <TableHead>{t("name")}</TableHead>
            <TableHead className="max-sm:hidden">{t("coefficient")}</TableHead>
            {canManage && (
              <TableHead className="text-end">
                <span className="max-sm:sr-only">{tCommon("actions")}</span>
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {assigned.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={canManage ? 3 : 2}
                className="text-center text-muted-foreground"
              >
                {tCommon("noResults")}
              </TableCell>
            </TableRow>
          )}
          {rows.map((row) => (
            <TableRow key={row.subjectId}>
              <TableCell className="font-medium whitespace-normal">
                <span className="flex items-center gap-3">
                  <RowTile>
                    <BookOpen />
                  </RowTile>
                  <span className="min-w-0 font-semibold">
                    {row.nameFr}
                    <span className="block text-xs font-normal text-muted-foreground sm:hidden">
                      {t("coefficient")} : {row.coefficient}
                    </span>
                  </span>
                </span>
              </TableCell>
              <TableCell className="max-sm:hidden">
                <Badge className="tabular-nums">{row.coefficient}</Badge>
              </TableCell>
              {canManage && (
                <TableCell className="text-end">
                  <Button
                    size="icon"
                    variant="rowDanger"
                    aria-label={`${tCommon("delete")} : ${row.nameFr}`}
                    disabled={isPending}
                    onClick={() => handleRemove(row.subjectId)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {assigned.length > 0 && <Pager {...pager} />}
    </div>
  );
}
