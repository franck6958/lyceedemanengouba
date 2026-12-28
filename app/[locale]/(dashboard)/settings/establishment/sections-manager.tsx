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
import type { Section } from "@/lib/generated/prisma/client";
import { sectionSchema, type SectionValues } from "@/lib/validation/settings";
import { createSection } from "./actions";

export function SectionsManager({ sections }: { sections: Section[] }) {
  const t = useTranslations("settings.sections");
  const tSections = useTranslations("sections");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();

  const usedCodes = sections.map((s) => s.code);
  const availableCodes = (["FR", "EN"] as const).filter(
    (code) => !usedCodes.includes(code)
  );

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<SectionValues>({ resolver: zodResolver(sectionSchema) });

  const onSubmit = (values: SectionValues) => {
    startTransition(async () => {
      const result = await attempt(createSection(values));
      if (result === null) return;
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
        <h3 className="text-sm font-semibold">{t("title")}</h3>
        {availableCodes.length > 0 && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline">
                <Plus className="size-4" />
                {tCommon("add")}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("title")}</DialogTitle>
              </DialogHeader>
              <form
                onSubmit={handleSubmit(onSubmit)}
                className="flex flex-col gap-4"
              >
                <div className="flex flex-col gap-1.5">
                  <Label>Code</Label>
                  <Select
                    onValueChange={(value) =>
                      setValue("code", value as SectionValues["code"])
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="FR / EN" />
                    </SelectTrigger>
                    <SelectContent>
                      {availableCodes.map((code) => (
                        <SelectItem key={code} value={code}>
                          {tSections(code)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.code && (
                    <p className="text-sm text-destructive">
                      {tCommon("requiredField")}
                    </p>
                  )}
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="name_fr">{t("nameFr")}</Label>
                  <Input id="name_fr" {...register("name_fr")} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="name_en">{t("nameEn")}</Label>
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
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Code</TableHead>
            <TableHead>{t("nameFr")}</TableHead>
            <TableHead>{t("nameEn")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sections.length === 0 && (
            <TableRow>
              <TableCell colSpan={3} className="text-center text-muted-foreground">
                {tCommon("noResults")}
              </TableCell>
            </TableRow>
          )}
          {sections.map((section) => (
            <TableRow key={section.id}>
              <TableCell>
                <Badge className="py-1">{section.code}</Badge>
              </TableCell>
              <TableCell className="font-semibold">{section.nameFr}</TableCell>
              <TableCell>{section.nameEn}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
