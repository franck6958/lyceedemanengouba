"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Plus, Wallet } from "lucide-react";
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
import type { Class, FeeSchedule } from "@/lib/generated/prisma/client";
import {
  feeScheduleSchema,
  type FeeScheduleValues,
} from "@/lib/validation/fees";
import { createFeeSchedule } from "./actions";

export function FeeScheduleManager({
  schedules,
  classes,
  schoolYearId,
}: {
  schedules: FeeSchedule[];
  classes: Class[];
  schoolYearId: string;
}) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<FeeScheduleValues>({
    resolver: zodResolver(feeScheduleSchema),
    defaultValues: { school_year_id: schoolYearId },
  });

  const classNameById = (id: string | null) =>
    id ? classes.find((c) => c.id === id)?.name ?? id : "Toutes les classes";

  const onSubmit = (values: FeeScheduleValues) => {
    startTransition(async () => {
      const result = await createFeeSchedule(values);
      if (result?.error) {
        toast.error(result.error);
      } else {
        toast.success("Barème créé.");
        reset({ school_year_id: schoolYearId });
        setOpen(false);
      }
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Barèmes de frais</h3>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" variant="outline">
              <Plus className="size-4" />
              Ajouter
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Nouveau barème</DialogTitle>
            </DialogHeader>
            <form
              onSubmit={handleSubmit(onSubmit)}
              className="flex flex-col gap-4"
            >
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="category">Catégorie</Label>
                <Input
                  id="category"
                  placeholder="Inscription, Scolarité, APEE..."
                  {...register("category")}
                />
                {errors.category && (
                  <p className="text-sm text-destructive">
                    Ce champ est requis.
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="amount">Montant (FCFA)</Label>
                <Input
                  id="amount"
                  type="number"
                  min={1}
                  {...register("amount", { valueAsNumber: true })}
                />
                {errors.amount && (
                  <p className="text-sm text-destructive">
                    Ce champ est requis.
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Classe (optionnel)</Label>
                <Select onValueChange={(v) => setValue("class_id", v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Toutes les classes" />
                  </SelectTrigger>
                  <SelectContent>
                    {classes.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <DialogFooter>
                <Button type="submit" disabled={isPending}>
                  Enregistrer
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>
      <p className="text-xs text-muted-foreground">
        {schedules.length} barème{schedules.length > 1 ? "s" : ""}
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Catégorie</TableHead>
            <TableHead>Classe</TableHead>
            <TableHead>Montant</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {schedules.length === 0 && (
            <TableEmpty colSpan={3} icon={<Wallet />}>
              Aucun barème défini.
            </TableEmpty>
          )}
          {schedules.map((s) => (
            <TableRow key={s.id}>
              <TableCell className="font-medium">{s.category}</TableCell>
              <TableCell>
                <Badge variant="outline">{classNameById(s.classId)}</Badge>
              </TableCell>
              <TableCell>{s.amount.toLocaleString("fr-FR")} FCFA</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
