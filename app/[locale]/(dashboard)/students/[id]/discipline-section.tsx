"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Absence, Sanction } from "@/lib/generated/prisma/client";
import { formatDate } from "@/lib/format";
import { sanctionSchema, type SanctionValues } from "@/lib/validation/discipline";
import { createSanction } from "../../discipline/actions";

export function DisciplineSection({
  studentId,
  absences,
  sanctions,
  canManage,
}: {
  studentId: string;
  absences: Absence[];
  sanctions: Sanction[];
  canManage: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SanctionValues>({
    resolver: zodResolver(sanctionSchema),
    defaultValues: { student_id: studentId },
  });

  const onSubmit = (values: SanctionValues) => {
    startTransition(async () => {
      const result = await createSanction(values);
      if (result?.error) {
        toast.error(result.error);
      } else {
        toast.success("Sanction enregistrée.");
        reset({ student_id: studentId });
        setOpen(false);
      }
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h3 className="mb-2 text-sm font-semibold">Absences</h3>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Justifiée</TableHead>
              <TableHead>Motif</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {absences.length === 0 && (
              <TableRow>
                <TableCell colSpan={3} className="text-center text-muted-foreground">
                  Aucune absence enregistrée.
                </TableCell>
              </TableRow>
            )}
            {absences.map((a) => (
              <TableRow key={a.id}>
                <TableCell>{formatDate(a.date)}</TableCell>
                <TableCell>
                  {a.justified ? (
                    <Badge variant="secondary">Justifiée</Badge>
                  ) : (
                    <Badge variant="destructive">Non justifiée</Badge>
                  )}
                </TableCell>
                <TableCell>{a.justification}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Sanctions</h3>
          {canManage && (
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button size="sm" variant="outline">
                  <Plus className="size-4" />
                  Ajouter
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Nouvelle sanction</DialogTitle>
                </DialogHeader>
                <form
                  onSubmit={handleSubmit(onSubmit)}
                  className="flex flex-col gap-4"
                >
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="type">Type</Label>
                    <Input
                      id="type"
                      placeholder="Avertissement, blâme, exclusion..."
                      {...register("type")}
                    />
                    {errors.type && (
                      <p className="text-sm text-destructive">
                        Ce champ est requis.
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="reason">Motif</Label>
                    <Input id="reason" {...register("reason")} />
                    {errors.reason && (
                      <p className="text-sm text-destructive">
                        Ce champ est requis.
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="date">Date</Label>
                    <Input id="date" type="date" {...register("date")} />
                  </div>
                  <DialogFooter>
                    <Button type="submit" disabled={isPending}>
                      Enregistrer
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
              <TableHead>Type</TableHead>
              <TableHead>Motif</TableHead>
              <TableHead>Date</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sanctions.length === 0 && (
              <TableRow>
                <TableCell colSpan={3} className="text-center text-muted-foreground">
                  Aucune sanction.
                </TableCell>
              </TableRow>
            )}
            {sanctions.map((s) => (
              <TableRow key={s.id}>
                <TableCell className="font-medium">{s.type}</TableCell>
                <TableCell>{s.reason}</TableCell>
                <TableCell>{formatDate(s.date)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
