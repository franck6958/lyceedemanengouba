"use client";

import { useState, useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Pencil } from "lucide-react";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  studentDetailsSchema,
  type StudentDetailsValues,
} from "@/lib/validation/students";
import { updateStudentDetails } from "./record-actions";

/** Corrects what the "Informations" card shows. */
export function EditDetailsButton({ details }: { details: StudentDetailsValues }) {
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Pencil className="size-4" />
        {tCommon("edit")}
      </Button>
      {open && <DetailsDialog details={details} onClose={() => setOpen(false)} />}
    </>
  );
}

function DetailsDialog({
  details,
  onClose,
}: {
  details: StudentDetailsValues;
  onClose: () => void;
}) {
  const t = useTranslations("students");
  const tRecord = useTranslations("studentRecord");
  const tCommon = useTranslations("common");
  const [isPending, startTransition] = useTransition();
  const { register, handleSubmit, setValue } = useForm<StudentDetailsValues>({
    resolver: zodResolver(studentDetailsSchema),
    defaultValues: details,
  });

  const onSubmit = (values: StudentDetailsValues) =>
    startTransition(async () => {
      const result = await updateStudentDetails(values).catch(() => ({
        error: "failed",
      }));
      if ("error" in result && result.error) {
        toast.error(t("actionError"));
        return;
      }
      toast.success(t("updated"));
      onClose();
    });

  const field = (
    name: "dob" | "pob" | "father_name" | "mother_name" | "address",
    label: string,
    type = "text"
  ) => (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={`details-${name}`}>{label}</Label>
      <Input id={`details-${name}`} type={type} {...register(name)} />
    </div>
  );

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{tRecord("editDetails")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-4">
            {field("dob", t("dob"), "date")}
            {field("pob", t("pob"))}
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="details-gender">{t("gender")}</Label>
            <Select
              defaultValue={details.gender}
              onValueChange={(value) => setValue("gender", value as "M" | "F")}
            >
              <SelectTrigger id="details-gender" className="w-full">
                <SelectValue placeholder="—" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="F">{t("genderF")}</SelectItem>
                <SelectItem value="M">{t("genderM")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {field("father_name", t("fatherName"))}
            {field("mother_name", t("motherName"))}
          </div>
          {field("address", tRecord("address"))}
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
