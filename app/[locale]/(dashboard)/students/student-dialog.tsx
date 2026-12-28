"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Plus } from "lucide-react";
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
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAttempt } from "@/components/use-attempt";
import { studentSchema, type StudentValues } from "@/lib/validation/students";
import { createStudent, saveStudentPhoto, updateStudent } from "./actions";
import { StudentPhotoField } from "./student-photo-field";
import type { ClassOption, StudentRow } from "./students-browser";

/** The classes of a list, under the name of their section. */
export function ClassOptions({
  classes,
  labelOf = (c) => c.name,
}: {
  classes: ClassOption[];
  labelOf?: (c: ClassOption) => string;
}) {
  const tSections = useTranslations("sections");
  return (["FR", "EN"] as const).map((section) => {
    const own = classes.filter((c) => c.section === section);
    return (
      own.length > 0 && (
        <SelectGroup key={section}>
          <SelectLabel>{tSections(section)}</SelectLabel>
          {own.map((c) => (
            <SelectItem key={c.id} value={c.id}>
              {labelOf(c)}
            </SelectItem>
          ))}
        </SelectGroup>
      )
    );
  });
}

export function NewStudentButton({ classes }: { classes: ClassOption[] }) {
  const t = useTranslations("students");
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button className="max-sm:flex-1" onClick={() => setOpen(true)}>
        <Plus className="size-4" />
        {t("new")}
      </Button>
      {open && (
        <StudentDialog classes={classes} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

/** Registers a new student or, given one, changes their details. */
export function StudentDialog({
  student,
  classes,
  onClose,
}: {
  student?: StudentRow;
  classes: ClassOption[];
  onClose: () => void;
}) {
  const t = useTranslations("students");
  const tCommon = useTranslations("common");
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  /** Undefined until changed; null to remove the current one. */
  const [photo, setPhoto] = useState<Blob | null>();
  const gender =
    student?.gender === "M" || student?.gender === "F"
      ? student.gender
      : undefined;

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<StudentValues>({
    resolver: zodResolver(studentSchema),
    defaultValues: {
      matricule: student?.matricule ?? "",
      first_name: student?.firstName ?? "",
      last_name: student?.lastName ?? "",
      dob: student?.dob?.toISOString().slice(0, 10) ?? "",
      pob: student?.pob ?? "",
      gender,
      address: student?.address ?? "",
      father_name: student?.fatherName ?? "",
      mother_name: student?.motherName ?? "",
      class_id: student?.classId ?? "",
    },
  });

  const onSubmit = (values: StudentValues) => {
    startTransition(async () => {
      const result = student
        ? await attempt(updateStudent({ ...values, id: student.id }))
        : await attempt(createStudent(values));
      if (result === null) return;
      if (result?.error) {
        toast.error(
          t(result.error === "duplicate" ? "duplicate" : "actionError")
        );
        return;
      }
      if (photo !== undefined) {
        // The details are saved by now: say so if only the photo fails.
        const formData = new FormData();
        if (photo) formData.set("photo", photo, "photo.jpg");
        const saved = await saveStudentPhoto(result.studentId, formData).catch(
          () => ({ error: "failed" })
        );
        if ("error" in saved) {
          toast.error(t("photo.notSaved"));
          onClose();
          return;
        }
      }
      toast.success(t(student ? "updated" : "created"));
      onClose();
    });
  };

  const field = (
    name:
      | "matricule"
      | "last_name"
      | "first_name"
      | "dob"
      | "pob"
      | "father_name"
      | "mother_name",
    label: string,
    type = "text"
  ) => (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={`student-${name}`}>{label}</Label>
      <Input
        id={`student-${name}`}
        type={type}
        aria-invalid={!!errors[name]}
        {...register(name)}
      />
      {errors[name] && (
        <p className="text-sm text-destructive">{tCommon("requiredField")}</p>
      )}
    </div>
  );

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t(student ? "edit" : "new")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
          <StudentPhotoField
            current={
              student?.photoVersion
                ? `/api/student-photo/${student.id}?v=${student.photoVersion}`
                : null
            }
            photo={photo}
            onChange={setPhoto}
          />
          {field("matricule", t("matricule"))}
          <div className="grid grid-cols-2 gap-4">
            {field("last_name", t("lastName"))}
            {field("first_name", t("firstName"))}
          </div>
          <div className="grid grid-cols-2 gap-4">
            {field("dob", t("dob"), "date")}
            {field("pob", t("pob"))}
          </div>
          <div className="grid grid-cols-2 gap-4">
            {field("father_name", t("fatherName"))}
            {field("mother_name", t("motherName"))}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="student-gender">{t("gender")}</Label>
              <Select
                defaultValue={gender}
                onValueChange={(value) => setValue("gender", value as "M" | "F")}
              >
                <SelectTrigger id="student-gender" className="w-full">
                  <SelectValue placeholder="—" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="F">{t("genderF")}</SelectItem>
                  <SelectItem value="M">{t("genderM")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="student-class">{t("class")}</Label>
              <Select
                defaultValue={student?.classId ?? undefined}
                onValueChange={(value) =>
                  setValue("class_id", value, { shouldValidate: true })
                }
              >
                <SelectTrigger
                  id="student-class"
                  className="w-full"
                  aria-invalid={!!errors.class_id}
                >
                  <SelectValue placeholder="—" />
                </SelectTrigger>
                <SelectContent>
                  <ClassOptions classes={classes} />
                </SelectContent>
              </Select>
              {errors.class_id && (
                <p className="text-sm text-destructive">
                  {tCommon("requiredField")}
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
  );
}
