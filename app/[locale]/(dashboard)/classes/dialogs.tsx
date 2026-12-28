"use client";

import { type ComponentProps, type ReactNode, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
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
import { useAttempt } from "@/components/use-attempt";
import {
  classSchema,
  subjectSchema,
  type ClassValues,
  type SubjectValues,
} from "@/lib/validation/classes";
import { createClass, createSubject } from "./actions";

export type SectionOption = { id: string; code: "FR" | "EN" };
type DialogProps = { sections: SectionOption[]; onClose: () => void };

export function ClassDialog({ sections, onClose }: DialogProps) {
  const t = useTranslations("classes");
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<ClassValues>({ resolver: zodResolver(classSchema) });

  const onSubmit = (values: ClassValues) =>
    startTransition(async () => {
      const result = await attempt(createClass(values));
      if (result === null) return;
      if (result.error) {
        toast.error(
          t(
            result.error === "duplicate"
              ? "duplicateClass"
              : result.error === "no_current_school_year"
                ? "noYear"
                : "error"
          )
        );
        return;
      }
      toast.success(t("classCreated"));
      onClose();
    });

  return (
    <FormDialog
      title={t("newClass")}
      isPending={isPending}
      onSubmit={handleSubmit(onSubmit)}
      onClose={onClose}
    >
      <SectionField
        sections={sections}
        invalid={!!errors.section_id}
        onChange={(id) => setValue("section_id", id, { shouldValidate: true })}
      />
      <div className="grid grid-cols-2 gap-4">
        <Field
          id="class-name"
          label={t("name")}
          placeholder="6ème A"
          invalid={!!errors.name}
          {...register("name")}
        />
        <Field
          id="class-level"
          label={t("level")}
          placeholder="6ème"
          invalid={!!errors.level}
          {...register("level")}
        />
      </div>
      <Field
        id="class-capacity"
        label={t("capacityLabel")}
        hint={t("capacityHint")}
        type="number"
        inputMode="numeric"
        min={0}
        invalid={!!errors.capacity}
        {...register("capacity", { valueAsNumber: true })}
      />
    </FormDialog>
  );
}

export function SubjectDialog({ sections, onClose }: DialogProps) {
  const t = useTranslations("classes");
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<SubjectValues>({ resolver: zodResolver(subjectSchema) });

  const onSubmit = (values: SubjectValues) =>
    startTransition(async () => {
      const result = await attempt(createSubject(values));
      if (result === null) return;
      if (result.error) {
        toast.error(
          t(result.error === "duplicate" ? "duplicateSubject" : "error")
        );
        return;
      }
      toast.success(t("subjectCreated"));
      onClose();
    });

  return (
    <FormDialog
      title={t("newSubject")}
      isPending={isPending}
      onSubmit={handleSubmit(onSubmit)}
      onClose={onClose}
    >
      <SectionField
        sections={sections}
        invalid={!!errors.section_id}
        onChange={(id) => setValue("section_id", id, { shouldValidate: true })}
      />
      <Field
        id="subject-fr"
        label={t("nameFr")}
        placeholder="Mathématiques"
        invalid={!!errors.name_fr}
        {...register("name_fr")}
      />
      <Field
        id="subject-en"
        label={t("nameEn")}
        placeholder="Mathematics"
        invalid={!!errors.name_en}
        {...register("name_en")}
      />
    </FormDialog>
  );
}

function FormDialog({
  title,
  isPending,
  onSubmit,
  onClose,
  children,
}: {
  title: string;
  isPending: boolean;
  onSubmit: ComponentProps<"form">["onSubmit"];
  onClose: () => void;
  children: ReactNode;
}) {
  const tCommon = useTranslations("common");
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
          {children}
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

function SectionField({
  sections,
  invalid,
  onChange,
}: {
  sections: SectionOption[];
  invalid: boolean;
  onChange: (id: string) => void;
}) {
  const t = useTranslations("classes");
  const tCommon = useTranslations("common");
  const tSections = useTranslations("sections");
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="section">{t("section")}</Label>
      <Select onValueChange={onChange}>
        <SelectTrigger id="section" className="w-full" aria-invalid={invalid}>
          <SelectValue placeholder="—" />
        </SelectTrigger>
        <SelectContent>
          {sections.map((s) => (
            <SelectItem key={s.id} value={s.id}>
              {tSections(s.code)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {invalid && (
        <p className="text-sm text-destructive">{tCommon("requiredField")}</p>
      )}
    </div>
  );
}

function Field({
  id,
  label,
  hint,
  invalid,
  ...props
}: ComponentProps<"input"> & {
  id: string;
  label: string;
  hint?: string;
  invalid: boolean;
}) {
  const tCommon = useTranslations("common");
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} aria-invalid={invalid} {...props} />
      {invalid ? (
        <p className="text-sm text-destructive">{tCommon("requiredField")}</p>
      ) : (
        hint && <p className="text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}
