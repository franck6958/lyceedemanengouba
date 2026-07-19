"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { BookOpen, Plus } from "lucide-react";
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
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Subject, Section } from "@/lib/generated/prisma/client";
import { subjectSchema, type SubjectValues } from "@/lib/validation/classes";
import { createSubject } from "./actions";

export function SubjectsManager({
  subjects,
  sections,
  canManage,
}: {
  subjects: Subject[];
  sections: Section[];
  canManage: boolean;
}) {
  const t = useTranslations("classes");
  const tCommon = useTranslations("common");
  const tSections = useTranslations("sections");
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const sectionName = (id: string) =>
    sections.find((s) => s.id === id)?.nameFr ?? "";

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<SubjectValues>({ resolver: zodResolver(subjectSchema) });

  const onSubmit = (values: SubjectValues) => {
    startTransition(async () => {
      const result = await createSubject(values);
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
        <h3 className="text-sm font-semibold">{t("newSubject")}</h3>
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
                <DialogTitle>{t("newSubject")}</DialogTitle>
              </DialogHeader>
              <form
                onSubmit={handleSubmit(onSubmit)}
                className="flex flex-col gap-4"
              >
                <div className="flex flex-col gap-1.5">
                  <Label>{t("title")}</Label>
                  <Select
                    onValueChange={(value) => setValue("section_id", value)}
                  >
                    <SelectTrigger>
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
                  {errors.section_id && (
                    <p className="text-sm text-destructive">
                      {tCommon("requiredField")}
                    </p>
                  )}
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="name_fr">{t("name")} (FR)</Label>
                  <Input id="name_fr" {...register("name_fr")} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="name_en">{t("name")} (EN)</Label>
                  <Input id="name_en" {...register("name_en")} />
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
        {tCommon("results", { count: subjects.length })}
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("name")}</TableHead>
            <TableHead>{t("title")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {subjects.length === 0 && (
            <TableEmpty colSpan={2} icon={<BookOpen />}>
              {tCommon("noResults")}
            </TableEmpty>
          )}
          {subjects.map((subject) => (
            <TableRow key={subject.id}>
              <TableCell className="font-medium">{subject.nameFr}</TableCell>
              <TableCell>
                <Badge variant="outline">{sectionName(subject.sectionId)}</Badge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
