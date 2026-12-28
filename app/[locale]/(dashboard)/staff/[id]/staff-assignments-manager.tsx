"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Plus, School, Trash2 } from "lucide-react";
import { RowTile } from "@/components/row-tile";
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
import type {
  Class as ClassRow,
  Subject as SubjectRow,
  StaffAssignment,
} from "@/lib/generated/prisma/client";
import {
  staffAssignmentSchema,
  type StaffAssignmentValues,
} from "@/lib/validation/staff";
import { addStaffAssignment, removeStaffAssignment } from "../actions";

type AssignmentRow = StaffAssignment & {
  class: ClassRow;
  subject: SubjectRow;
};

export function StaffAssignmentsManager({
  staffId,
  assignments,
  classes,
  subjects,
}: {
  staffId: string;
  assignments: AssignmentRow[];
  classes: ClassRow[];
  subjects: SubjectRow[];
}) {
  const t = useTranslations("staff");
  const tClasses = useTranslations("classes");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const { rows, pager } = usePaged(assignments);
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();

  const {
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<StaffAssignmentValues>({
    resolver: zodResolver(staffAssignmentSchema),
    defaultValues: { staff_id: staffId },
  });

  const onSubmit = (values: StaffAssignmentValues) => {
    startTransition(async () => {
      const result = await attempt(addStaffAssignment(values));
      if (result === null) return;
      if (result?.error) {
        toast.error(tCommon("requiredField"));
      } else {
        toast.success(tCommon("save"));
        reset({ staff_id: staffId });
        setOpen(false);
      }
    });
  };

  const handleRemove = (subjectId: string, classId: string) => {
    startTransition(async () => {
      const result = await attempt(removeStaffAssignment(staffId, subjectId, classId));
      if (result === null) return;
      if (result && "error" in result) toast.error(tClasses("error"));
    });
  };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{t("assignments")}</h3>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" variant="outline">
              <Plus className="size-4" />
              {tCommon("add")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("assignments")}</DialogTitle>
            </DialogHeader>
            <form
              onSubmit={handleSubmit(onSubmit)}
              className="flex flex-col gap-4"
            >
              <div className="flex flex-col gap-1.5">
                <Label>{tClasses("title")}</Label>
                <Select onValueChange={(value) => setValue("class_id", value)}>
                  <SelectTrigger>
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent>
                    {classes.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.class_id && (
                  <p className="text-sm text-destructive">
                    {tCommon("requiredField")}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>{tClasses("name")}</Label>
                <Select
                  onValueChange={(value) => setValue("subject_id", value)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent>
                    {subjects.map((s) => (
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
            <TableHead>{tClasses("title")}</TableHead>
            <TableHead className="max-sm:hidden">{tClasses("name")}</TableHead>
            <TableHead className="text-end">
              <span className="max-sm:sr-only">{tCommon("actions")}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {assignments.length === 0 && (
            <TableRow>
              <TableCell colSpan={3} className="text-center text-muted-foreground">
                {tCommon("noResults")}
              </TableCell>
            </TableRow>
          )}
          {rows.map((a) => (
            <TableRow key={`${a.classId}-${a.subjectId}`}>
              <TableCell className="font-medium whitespace-normal">
                <span className="flex items-center gap-3">
                  <RowTile>
                    <School />
                  </RowTile>
                  <span className="min-w-0 font-semibold">
                    {a.class.name}
                    <span className="block text-xs font-normal text-muted-foreground sm:hidden">
                      {a.subject.nameFr}
                    </span>
                  </span>
                </span>
              </TableCell>
              <TableCell className="whitespace-normal max-sm:hidden">
                {a.subject.nameFr}
              </TableCell>
              <TableCell className="text-end">
                <Button
                  size="icon"
                  variant="rowDanger"
                  aria-label={`${tCommon("delete")} : ${a.class.name}, ${a.subject.nameFr}`}
                  disabled={isPending}
                  onClick={() => handleRemove(a.subjectId, a.classId)}
                >
                  <Trash2 className="size-4" />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {assignments.length > 0 && <Pager {...pager} />}
    </div>
  );
}
