"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Plus, School } from "lucide-react";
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
import { Link } from "@/i18n/navigation";
import type { Class, Section } from "@/lib/generated/prisma/client";
import { classSchema, type ClassValues } from "@/lib/validation/classes";
import { createClass } from "./actions";

export function ClassesManager({
  classes,
  sections,
  canManage,
  hasCurrentSchoolYear,
}: {
  classes: Class[];
  sections: Section[];
  canManage: boolean;
  hasCurrentSchoolYear: boolean;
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
  } = useForm<ClassValues>({ resolver: zodResolver(classSchema) });

  const onSubmit = (values: ClassValues) => {
    startTransition(async () => {
      const result = await createClass(values);
      if (result?.error === "no_current_school_year") {
        toast.error("Définissez une année scolaire courante d'abord.");
      } else if (result?.error) {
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
        {canManage && hasCurrentSchoolYear && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline">
                <Plus className="size-4" />
                {t("newClass")}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("newClass")}</DialogTitle>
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
                  <Label htmlFor="name">{t("name")}</Label>
                  <Input id="name" placeholder="6e A" {...register("name")} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="level">{t("level")}</Label>
                  <Input id="level" placeholder="6e" {...register("level")} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="capacity">{t("capacity")}</Label>
                  <Input
                    id="capacity"
                    type="number"
                    min={0}
                    {...register("capacity", { valueAsNumber: true })}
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
      {!hasCurrentSchoolYear && (
        <p className="text-sm text-muted-foreground">
          Définissez une année scolaire courante dans Administration &gt;
          Établissement pour créer des classes.
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        {tCommon("results", { count: classes.length })}
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("name")}</TableHead>
            <TableHead>{t("level")}</TableHead>
            <TableHead>{t("title")}</TableHead>
            <TableHead>{t("capacity")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {classes.length === 0 && (
            <TableEmpty colSpan={4} icon={<School />}>
              {tCommon("noResults")}
            </TableEmpty>
          )}
          {classes.map((klass) => (
            <TableRow key={klass.id}>
              <TableCell className="font-medium">
                <Link
                  href={`/classes/${klass.id}`}
                  className="hover:underline"
                >
                  {klass.name}
                </Link>
              </TableCell>
              <TableCell>{klass.level}</TableCell>
              <TableCell>
                <Badge variant="outline">{sectionName(klass.sectionId)}</Badge>
              </TableCell>
              <TableCell>{klass.capacity}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
